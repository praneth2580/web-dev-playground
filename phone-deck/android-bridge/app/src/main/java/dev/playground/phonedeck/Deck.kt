package dev.playground.phonedeck

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.service.notification.StatusBarNotification
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * The bridge: owns the WebSocket server and the media / volume / call hubs, runs pairing and
 * authentication, enforces each app's scopes and sends every app only the data it may see.
 *
 * Threading: hub work and all state changes run on the main looper; socket reads happen on
 * server threads (messages are posted here) and writes on per-client writer threads.
 */
object Deck : WsServer.Listener {
    private const val TAG = "PhoneDeck"
    const val PROTOCOL_VERSION = 2
    private val main = Handler(Looper.getMainLooper())

    private lateinit var app: Context
    private lateinit var prefs: Prefs
    lateinit var store: ClientStore
        private set
    private val gate = SecurityGate()
    private var server: WsServer? = null
    private var media: MediaHub? = null
    private var volume: VolumeHub? = null
    private var call: CallHub? = null

    @Volatile var running = false
        private set
    var lastError: String? = null
        private set

    /** "Disconnect" from the notification pauses the bridge so apps can't silently reconnect. */
    var pausedUntil = 0L
        private set
    val paused: Boolean get() = pausedUntil > System.currentTimeMillis()

    /** Settings screen visibility: when visible, pairing requests open the approval screen directly. */
    var uiVisible = false

    /** Lets the settings / approval screens refresh. Always invoked on the main thread. */
    val listeners = mutableSetOf<() -> Unit>()

    fun init(context: Context) {
        if (::app.isInitialized) return
        app = context.applicationContext
        prefs = Prefs(app)
        store = ClientStore(app)
    }

    val connected: List<WsServer.Client> get() = server?.clients?.filter { it.authed } ?: emptyList()

    fun start(context: Context, listenerComponent: ComponentName) {
        init(context)
        if (running) return
        media = MediaHub(app, listenerComponent, main, { schedule(SECTION_MEDIA) }, ::broadcastArt).also {
            try { it.start() } catch (e: SecurityException) { Log.w(TAG, "No media session access", e) }
        }
        volume = VolumeHub(app, main, { schedule(SECTION_VOLUME) }, { sendError(Scope.VOLUME, it) }).also { it.start() }
        call = CallHub(app, main, { schedule(SECTION_CALL) }, { sendError(Scope.CALLS, it) }).also { it.start() }
        startServer()
        running = true
        notifyStatus()
    }

    fun stop() {
        if (!running) return
        running = false
        gate.take(gate.pending?.id ?: "")
        Notifier.cancelPairRequest(app)
        server?.stop(); server = null
        media?.stop(); media = null
        volume?.stop(); volume = null
        call?.stop(); call = null
        Notifier.updateConnected(app, emptyList())
        notifyStatus()
    }

    private fun startServer() {
        server?.stop()
        lastError = null
        server = try {
            WsServer(prefs.port, this).also { it.start() }
        } catch (e: Exception) {
            lastError = "Port ${prefs.port} unavailable: ${e.message}"
            Log.e(TAG, lastError!!, e)
            null
        }
    }

    /** Apply a new port: drops existing connections. */
    fun restartServer() {
        if (!running) return
        startServer()
        updateConnectedNotice()
        notifyStatus()
    }

    /** Called by the settings screen after the user grants permissions. */
    fun refreshPermissions() {
        if (!running) return
        call?.refresh()
        schedule(SECTION_CAPS)
    }

    fun onNotificationPosted(sbn: StatusBarNotification) = call?.onNotificationPosted(sbn)
    fun onNotificationRemoved(sbn: StatusBarNotification) = call?.onNotificationRemoved(sbn)

    // ───── User actions (from the bridge UI / notifications) ─────

    fun revoke(id: String) {
        store.revoke(id)
        server?.clients?.filter { it.session?.id == id }?.forEach { it.close(4004, "Access revoked") }
        updateConnectedNotice()
        notifyStatus()
    }

    fun revokeAll() {
        store.revokeAll()
        server?.clients?.filter { it.authed }?.forEach { it.close(4004, "Access revoked") }
        updateConnectedNotice()
        notifyStatus()
    }

    fun setScopes(id: String, scopes: Set<Scope>) {
        store.setScopes(id, scopes)
        for (c in connected.filter { it.session?.id == id }) {
            c.scopes = scopes
            c.send(authJson(c).toString())
            c.send(stateFor(c, ALL_SECTIONS).toString())
        }
        notifyStatus()
    }

    /** Disconnect every app and refuse reconnections for [minutes]. */
    fun pause(minutes: Int) {
        pausedUntil = System.currentTimeMillis() + minutes * 60_000L
        server?.clients?.forEach { it.close(4005, "Bridge paused by the user") }
        store.log("Paused for $minutes min — all apps disconnected")
        updateConnectedNotice()
        notifyStatus()
    }

    fun resume() {
        pausedUntil = 0
        notifyStatus()
    }

    /** One-time link that opens the Phone Deck PWA already paired (tapping the button is the approval). */
    fun pairingLink(): String? {
        if (!::store.isInitialized) return null
        val origin = Prefs.originOf(prefs.pwaUrl) ?: return null
        val ticket = store.issueTicket(origin, "Phone Deck web app", Scope.entries.toSet())
        val base = prefs.pwaUrl.substringBefore('#')
        return "$base#ticket=$ticket&port=${prefs.port}"
    }

    // ───── Pairing approval ─────

    val pendingRequest: SecurityGate.PairRequest? get() = gate.pending

    fun resolvePairing(id: String, allow: Boolean, scopes: Set<Scope>) {
        val req = gate.take(id) ?: return
        Notifier.cancelPairRequest(app)
        val client = req.client
        client.pairing = false
        if (!allow) {
            gate.denied(req.origin)
            store.log("Denied “${req.name}” (${req.origin ?: "local app"})")
            client.send(JSONObject().put("type", "pair-failed").put("reason", "denied").toString())
            main.postDelayed({ client.close(4003, "Denied by user") }, 200)
        } else if (client.isClosed) {
            store.log("“${req.name}” disconnected before approval — nothing was granted")
        } else {
            val granted = scopes.intersect(req.scopes)
            val (approved, token) = store.approve(req.name, req.origin, granted)
            client.send(JSONObject()
                .put("type", "paired")
                .put("clientId", approved.id)
                .put("token", token)
                .put("scopes", JSONArray(granted.map { it.id }))
                .toString())
            signIn(client, approved)
        }
        notifyStatus()
    }

    private fun expirePairing() {
        val req = gate.expirePending() ?: return
        Notifier.cancelPairRequest(app)
        req.client.pairing = false
        store.log("Request from “${req.name}” expired")
        req.client.send(JSONObject().put("type", "pair-failed").put("reason", "expired").toString())
        main.postDelayed({ req.client.close(4003, "Pairing expired") }, 200)
        notifyStatus()
    }

    // ───── WebSocket callbacks (server threads) ─────

    /** Opaque ("null") origins come from sandboxed/file pages that can't be identified — refuse them. */
    override fun allowOrigin(origin: String?) = origin != "null"

    override fun onOpen(client: WsServer.Client) {
        // A socket must authenticate or start pairing within 5 s.
        main.postDelayed({ if (!client.authed && !client.pairing) client.close(4001, "Authentication timeout") }, 5000)
    }

    override fun onClose(client: WsServer.Client) {
        main.post {
            val p = gate.pending
            if (p != null && p.client === client) {
                gate.take(p.id)
                Notifier.cancelPairRequest(app)
                store.log("“${p.name}” withdrew its request")
            }
            if (client.authed) updateConnectedNotice()
            notifyStatus()
        }
    }

    override fun onText(client: WsServer.Client, text: String) {
        val msg = try { JSONObject(text) } catch (_: Exception) { return }
        main.post { if (!client.isClosed) handle(client, msg) }
    }

    private fun handle(client: WsServer.Client, m: JSONObject) {
        val type = m.optString("type")
        if (!client.authed) {
            when (type) {
                "hello" -> hello(client, m)
                "pair" -> pair(client, m)
                "ping" -> client.send("""{"type":"pong"}""")
                else -> client.close(4001, "Not authenticated")
            }
            return
        }
        when (type) {
            "ping" -> client.send("""{"type":"pong"}""")
            "sync" -> client.send(stateFor(client, ALL_SECTIONS).toString())
            "media", "session", "volume", "ringer", "call" -> perform(m) { client.has(it) }?.let { missing ->
                client.send(errorJson("forbidden", "This app hasn't been given ${missing.title} access").put("scope", missing.id).toString())
            }
            "forget" -> { // the app asks to be unpaired
                client.session?.let { store.log("“${it.name}” unpaired itself"); revoke(it.id) }
            }
            else -> client.send(errorJson("unknown-type", "Unknown message type: $type").toString())
        }
    }

    /**
     * Runs a control command (WebSocket clients and automation actions share this path).
     * Returns the scope that's missing if the caller isn't allowed, otherwise null.
     */
    private fun perform(m: JSONObject, has: (Scope) -> Boolean): Scope? {
        when (m.optString("type")) {
            "media", "session" -> {
                if (!has(Scope.MEDIA)) return Scope.MEDIA
                if (m.optString("type") == "session") media?.select(m.optString("id"))
                else media?.command(
                    m.optString("action"),
                    if (m.has("position")) m.optLong("position") else null,
                    m.optString("id").takeIf { it.isNotEmpty() },
                )
            }
            "volume" -> {
                if (!has(Scope.VOLUME)) return Scope.VOLUME
                volume?.set(
                    m.optString("stream"),
                    if (m.has("level")) m.optInt("level") else null,
                    if (m.has("step")) m.optInt("step") else null,
                    if (m.has("mute")) m.optBoolean("mute") else null,
                )
            }
            "ringer" -> {
                if (!has(Scope.VOLUME)) return Scope.VOLUME
                volume?.ringer(m.optString("mode"))
            }
            "call" -> {
                if (!has(Scope.CALLS)) return Scope.CALLS
                call?.command(m.optString("action"), if (m.has("on")) m.optBoolean("on") else null)
            }
        }
        return null
    }

    // ───── Automation (Tasker / MacroDroid plugin) ─────

    /** Why an automation action didn't run, or null if it did. Main thread only. */
    fun runAutomation(bundle: android.os.Bundle?): String? {
        val (cfg, sig) = Automation.fromBundle(bundle) ?: return "This action isn't a valid Phone Deck action — edit it again."
        val host = store.verifyAutomation(cfg.hostId, cfg.payload(), sig)
        if (host == null) {
            blockedAutomation()
            return "This action's access was revoked — edit it again to re-approve."
        }
        if (paused) return "Phone Deck Bridge is paused."
        if (!running) return "Phone Deck Bridge isn't running — check Notification access."
        val missing = perform(Automation.toCommand(app, cfg)) { it in host.scopes } ?: return null
        store.log("Blocked “${host.name}”: ${Automation.blurb(cfg)} needs ${missing.title} access")
        notifyStatus()
        return "“${host.name}” doesn't have ${missing.title} access in Phone Deck Bridge."
    }

    private var lastBlockedLog = 0L
    private fun blockedAutomation() {
        val now = System.currentTimeMillis()
        if (now - lastBlockedLog < 60_000) return // a forging app shouldn't be able to flood the log
        lastBlockedLog = now
        store.log("Blocked an automation action with a revoked or invalid signature")
        notifyStatus()
    }

    private fun hello(client: WsServer.Client, m: JSONObject) {
        val origin = client.origin
        if (paused) return fail(client, "paused", close = true, countFailure = false)
        gate.checkAuthAllowed(origin)?.let { return fail(client, it, close = true, countFailure = false) }

        val ticket = m.optString("ticket")
        if (ticket.isNotEmpty()) {
            val redeemed = store.redeemTicket(ticket, origin) ?: return fail(client, "bad-ticket", close = true)
            val (approved, token) = redeemed
            client.send(JSONObject().put("type", "paired").put("clientId", approved.id).put("token", token)
                .put("scopes", JSONArray(approved.scopes.map { it.id })).toString())
            signIn(client, approved)
            return
        }

        val id = m.optString("clientId")
        val token = m.optString("token")
        if (id.isEmpty() || token.isEmpty()) {
            // Not paired yet: tell the client it may send a "pair" request (socket stays open).
            client.send(JSONObject().put("type", "auth").put("ok", false).put("reason", "pairing-required")
                .put("pairing", prefs.allowPairing).put("v", PROTOCOL_VERSION).toString())
            return
        }
        val approved = store.authenticate(id, token, origin) ?: return fail(client, "unknown-client", close = true)
        signIn(client, approved)
    }

    private fun fail(client: WsServer.Client, reason: String, close: Boolean, countFailure: Boolean = true) {
        if (countFailure) {
            gate.recordAuthFailure(client.origin)
            store.log("Rejected a connection from ${client.origin ?: "a local app"} ($reason)")
        }
        client.send(JSONObject().put("type", "auth").put("ok", false).put("reason", reason).put("v", PROTOCOL_VERSION).toString())
        if (close) main.postDelayed({ client.close(4003, reason) }, 200)
        notifyStatus()
    }

    private fun signIn(client: WsServer.Client, approved: ApprovedClient) {
        client.scopes = approved.scopes
        client.session = approved
        client.send(authJson(client).toString())
        if (client.has(Scope.MEDIA)) media?.lastArt()?.let { (k, d) -> client.send(artJson(k, d)) }
        client.send(stateFor(client, ALL_SECTIONS).toString())
        updateConnectedNotice()
        notifyStatus()
    }

    private fun pair(client: WsServer.Client, m: JSONObject) {
        val origin = client.origin
        fun reject(reason: String) {
            client.send(JSONObject().put("type", "pair-failed").put("reason", reason).toString())
        }
        if (paused) return reject("paused")
        if (!prefs.allowPairing) return reject("pairing-disabled")
        gate.checkPairAllowed(origin)?.let { return reject(it) }

        val name = sanitizeName(m.optString("name"))
        val requested = Scope.parse(m.optJSONArray("scopes")).ifEmpty { Scope.entries.toSet() }
        val req = gate.openRequest(name, origin, requested, client)
        client.pairing = true
        client.send(JSONObject()
            .put("type", "pair-pending")
            .put("code", req.code)
            .put("expiresIn", SecurityGate.PAIR_TIMEOUT_MS / 1000)
            .toString())
        store.log("“$name” (${origin ?: "local app"}) asked for ${requested.joinToString { it.title }}")
        Notifier.showPairRequest(app, req)
        if (uiVisible) {
            app.startActivity(Intent(app, ApprovalActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(ApprovalActivity.EXTRA_ID, req.id))
        }
        main.postDelayed({ expirePairing() }, SecurityGate.PAIR_TIMEOUT_MS + 50)
        notifyStatus()
    }

    /** Display names are chosen by the requesting app: keep them short and printable. */
    private fun sanitizeName(raw: String): String {
        val clean = raw.filter { !it.isISOControl() && Character.getType(it) != Character.FORMAT.toInt() }
            .replace(Regex("\\s+"), " ").trim().take(40)
        return clean.ifEmpty { "Unnamed app" }
    }

    // ───── State fan-out ─────

    private const val SECTION_MEDIA = 1
    private const val SECTION_VOLUME = 2
    private const val SECTION_CALL = 4
    private const val SECTION_CAPS = 8
    private const val ALL_SECTIONS = 15
    private var pending = 0
    private val flush = Runnable {
        val sections = pending
        pending = 0
        val built = buildSections(sections)
        for (c in connected) {
            val msg = filterFor(c, built, sections)
            if (msg.length() > 1) c.send(msg.toString())
        }
    }

    /** Coalesce bursts of callbacks (e.g. metadata + state + volume) into one message per app. */
    private fun schedule(section: Int) {
        pending = pending or section
        main.removeCallbacks(flush)
        main.postDelayed(flush, 40)
    }

    private fun buildSections(sections: Int): Map<String, JSONObject> = buildMap {
        if (sections and SECTION_MEDIA != 0) media?.let { put("media", it.toJson()) }
        if (sections and SECTION_VOLUME != 0) volume?.let { put("volume", it.toJson()) }
        if (sections and SECTION_CALL != 0) call?.let { put("call", it.toJson()) }
    }

    private fun filterFor(c: WsServer.Client, built: Map<String, JSONObject>, sections: Int): JSONObject {
        val msg = JSONObject().put("type", "state")
        if (c.has(Scope.MEDIA)) built["media"]?.let { msg.put("media", it) }
        if (c.has(Scope.VOLUME)) built["volume"]?.let { msg.put("volume", it) }
        if (c.has(Scope.CALLS)) built["call"]?.let { msg.put("call", it) }
        if (sections and (SECTION_CAPS or SECTION_CALL) != 0) msg.put("caps", capsFor(c))
        return msg
    }

    private fun stateFor(c: WsServer.Client, sections: Int) = filterFor(c, buildSections(sections), sections or SECTION_CAPS)

    private fun capsFor(c: WsServer.Client): JSONObject = JSONObject().apply {
        put("scopes", JSONArray(c.scopes.map { it.id }))
        if (c.has(Scope.MEDIA)) put("media", media != null && hasNotificationAccess(app))
        if (c.has(Scope.VOLUME)) put("dnd", volume?.dndGranted ?: false)
        if (c.has(Scope.CALLS)) {
            put("phoneState", call?.canReadState ?: false)
            put("answer", call?.canAnswer ?: false)
            put("end", call?.canEnd ?: false)
        }
    }

    private fun authJson(c: WsServer.Client) = JSONObject()
        .put("type", "auth").put("ok", true)
        .put("bridge", "phone-deck-bridge").put("v", PROTOCOL_VERSION)
        .put("clientId", c.session?.id)
        .put("name", c.session?.name)
        .put("scopes", JSONArray(c.scopes.map { it.id }))

    private fun artJson(key: String, data: String) =
        JSONObject().put("type", "art").put("key", key).put("data", data).toString()

    private fun broadcastArt(key: String, data: String) {
        val text = artJson(key, data)
        connected.filter { it.has(Scope.MEDIA) }.forEach { it.send(text) }
    }

    private fun errorJson(code: String, message: String) =
        JSONObject().put("type", "error").put("code", code).put("message", message)

    private fun sendError(scope: Scope, message: String) {
        val text = errorJson("failed", message).toString()
        connected.filter { it.has(scope) }.forEach { it.send(text) }
    }

    private fun updateConnectedNotice() {
        if (!::app.isInitialized) return
        val names = if (prefs.connectedNotice) connected.mapNotNull { it.session?.name }.distinct() else emptyList()
        Notifier.updateConnected(app, names)
    }

    private fun notifyStatus() {
        if (Looper.myLooper() == Looper.getMainLooper()) listeners.toList().forEach { it() }
        else main.post { listeners.toList().forEach { it() } }
    }

    fun hasNotificationAccess(context: Context): Boolean {
        val flat = android.provider.Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
        return flat.split(':').any { ComponentName.unflattenFromString(it)?.packageName == context.packageName }
    }
}
