package dev.playground.phonedeck

import android.content.Context
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** What an approved client may do. Anything not granted is neither readable nor controllable. */
enum class Scope(val id: String, val title: String, val detail: String) {
    MEDIA("media", "Media", "See what's playing in any app and control playback"),
    VOLUME("volume", "Volume", "Read and change volume levels and ringer mode"),
    CALLS("calls", "Calls", "See incoming calls and caller names; answer, decline and hang up");

    companion object {
        fun parse(ids: Iterable<String>): Set<Scope> = ids.mapNotNull { id -> entries.firstOrNull { it.id == id } }.toSet()
        fun parse(arr: JSONArray?): Set<Scope> = parse((0 until (arr?.length() ?: 0)).map { arr!!.optString(it) })
    }
}

/**
 * An app the user approved. The secret token is never stored — only its SHA-256 hash.
 * [origin] binds browser clients to the website that paired; null means a native/local client.
 */
data class ApprovedClient(
    val id: String,
    val name: String,
    val origin: String?,
    val scopes: Set<Scope>,
    val tokenHash: String,
    val createdAt: Long,
    val lastSeen: Long,
) {
    fun toJson(): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("origin", origin ?: JSONObject.NULL)
        .put("scopes", JSONArray(scopes.map { it.id }))
        .put("tokenHash", tokenHash).put("createdAt", createdAt).put("lastSeen", lastSeen)

    companion object {
        fun fromJson(o: JSONObject) = ApprovedClient(
            id = o.getString("id"),
            name = o.optString("name", "Unknown app"),
            origin = if (o.isNull("origin")) null else o.optString("origin"),
            scopes = Scope.parse(o.optJSONArray("scopes")),
            tokenHash = o.getString("tokenHash"),
            createdAt = o.optLong("createdAt"),
            lastSeen = o.optLong("lastSeen"),
        )
    }
}

/** Persistent registry of approved clients, one-time pairing tickets and a short audit log. */
class ClientStore(context: Context) {
    private val sp = context.getSharedPreferences("phone_deck_clients", Context.MODE_PRIVATE)
    /** Per automation host (Tasker, MacroDroid…): HMAC key that signs each action saved in that host. */
    private val automationKeys = context.getSharedPreferences("phone_deck_automation_keys", Context.MODE_PRIVATE)
    private val rnd = SecureRandom()
    private val clients = LinkedHashMap<String, ApprovedClient>()

    private data class Ticket(val hash: String, val origin: String, val scopes: Set<Scope>, val name: String, val expires: Long)
    private val tickets = mutableListOf<Ticket>()

    init {
        val arr = try { JSONArray(sp.getString(KEY_CLIENTS, "[]")) } catch (_: Exception) { JSONArray() }
        val cutoff = System.currentTimeMillis() - UNUSED_EXPIRY_MS
        for (i in 0 until arr.length()) {
            val c = try { ApprovedClient.fromJson(arr.getJSONObject(i)) } catch (_: Exception) { continue }
            if (maxOf(c.lastSeen, c.createdAt) >= cutoff) clients[c.id] = c // forget long-unused apps
        }
        save()
        // Keys of forgotten or revoked automation hosts go with them.
        val stale = automationKeys.all.keys - clients.keys
        if (stale.isNotEmpty()) automationKeys.edit().apply { stale.forEach { remove(it) } }.apply()
    }

    @Synchronized fun all(): List<ApprovedClient> = clients.values.sortedByDescending { it.lastSeen }

    @Synchronized fun get(id: String): ApprovedClient? = clients[id]

    /** Creates a client and returns it with its plaintext token (shown to the client exactly once). */
    @Synchronized
    fun approve(name: String, origin: String?, scopes: Set<Scope>): Pair<ApprovedClient, String> {
        val token = randomToken(32)
        val now = System.currentTimeMillis()
        val c = ApprovedClient(randomToken(9), name, origin, scopes, sha256(token), now, now)
        clients[c.id] = c
        save()
        log("Approved “$name” (${origin ?: "local app"}) · ${scopes.joinToString { it.title }}")
        return c to token
    }

    /** Verifies id + token + origin binding. Returns the client on success. */
    @Synchronized
    fun authenticate(id: String, token: String, origin: String?): ApprovedClient? {
        val c = clients[id] ?: return null
        if (!MessageDigest.isEqual(sha256(token).toByteArray(), c.tokenHash.toByteArray())) return null
        if (c.origin != origin) return null // a web app's token is useless from any other site, and vice versa
        val seen = c.copy(lastSeen = System.currentTimeMillis())
        clients[id] = seen
        save()
        return seen
    }

    @Synchronized
    fun setScopes(id: String, scopes: Set<Scope>) {
        val c = clients[id] ?: return
        clients[id] = c.copy(scopes = scopes)
        save()
        log("Changed “${c.name}” access to ${scopes.joinToString { it.title }.ifEmpty { "nothing" }}")
    }

    @Synchronized
    fun revoke(id: String) {
        val c = clients.remove(id) ?: return
        save()
        automationKeys.edit().remove(id).apply() // every action saved in that host stops working
        log("Revoked “${c.name}”")
    }

    @Synchronized
    fun revokeAll() {
        if (clients.isEmpty()) return
        clients.clear()
        save()
        automationKeys.edit().clear().apply()
        log("Revoked all apps")
    }

    /**
     * One-time ticket for the bridge's own "Open Phone Deck" button: tapping it in the bridge *is* the
     * approval. Valid for 2 minutes, single use, only from [origin].
     */
    @Synchronized
    fun issueTicket(origin: String, name: String, scopes: Set<Scope>): String {
        val now = System.currentTimeMillis()
        tickets.removeAll { it.expires < now }
        val t = randomToken(24)
        tickets += Ticket(sha256(t), origin, scopes, name, now + 2 * 60_000)
        return t
    }

    @Synchronized
    fun redeemTicket(ticket: String, origin: String?): Pair<ApprovedClient, String>? {
        val now = System.currentTimeMillis()
        tickets.removeAll { it.expires < now }
        val h = sha256(ticket)
        val t = tickets.firstOrNull { MessageDigest.isEqual(it.hash.toByteArray(), h.toByteArray()) } ?: return null
        tickets.remove(t) // single use, even if the origin check fails
        if (t.origin != origin) {
            log("Blocked a pairing link used from ${origin ?: "a local app"} (issued for ${t.origin})")
            return null
        }
        return approve(t.name, origin, t.scopes)
    }

    // ───── Automation hosts (Tasker / MacroDroid plugin) ─────
    //
    // An automation app is approved like any other client (name, scopes, revocable), with origin
    // "automation:<package>". Its actions are stored inside that app, so each one carries an HMAC
    // signature made with a key only this bridge knows: a broadcast forged by any other app is
    // rejected, and revoking the host invalidates all of its saved actions at once.

    @Synchronized
    fun automationHost(origin: String): ApprovedClient? =
        clients.values.firstOrNull { it.origin == origin && automationKeys.contains(it.id) }

    @Synchronized
    fun approveAutomation(name: String, origin: String, scopes: Set<Scope>): ApprovedClient {
        val (c, _) = approve(name, origin, scopes) // its token is never used: it can't sign in over the socket
        automationKeys.edit().putString(c.id, randomToken(32)).apply()
        return c
    }

    @Synchronized
    fun signAutomation(id: String, payload: String): String? =
        automationKeys.getString(id, null)?.let { hmac(it, payload) }

    /** Returns the host if [sig] is valid for [payload]; refreshes its last-used time. */
    @Synchronized
    fun verifyAutomation(id: String, payload: String, sig: String): ApprovedClient? {
        val c = clients[id] ?: return null
        val key = automationKeys.getString(id, null) ?: return null
        if (!MessageDigest.isEqual(hmac(key, payload).toByteArray(), sig.toByteArray())) return null
        val seen = c.copy(lastSeen = System.currentTimeMillis())
        clients[id] = seen
        if (seen.lastSeen - lastSeenSaved > 60_000) { // don't rewrite prefs on every rapid-fire action
            lastSeenSaved = seen.lastSeen
            save()
        }
        return seen
    }
    private var lastSeenSaved = 0L

    private fun hmac(key: String, payload: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(key.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return mac.doFinal(payload.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    // ───── Audit log ─────

    @Synchronized
    fun log(text: String) {
        val arr = try { JSONArray(sp.getString(KEY_LOG, "[]")) } catch (_: Exception) { JSONArray() }
        val out = JSONArray().put(JSONObject().put("t", System.currentTimeMillis()).put("text", text))
        for (i in 0 until minOf(arr.length(), LOG_MAX - 1)) out.put(arr.get(i))
        sp.edit().putString(KEY_LOG, out.toString()).apply()
    }

    @Synchronized
    fun events(): List<Pair<Long, String>> {
        val arr = try { JSONArray(sp.getString(KEY_LOG, "[]")) } catch (_: Exception) { JSONArray() }
        return (0 until arr.length()).map { arr.getJSONObject(it).let { o -> o.optLong("t") to o.optString("text") } }
    }

    @Synchronized fun clearLog() = sp.edit().remove(KEY_LOG).apply()

    private fun save() {
        sp.edit().putString(KEY_CLIENTS, JSONArray(clients.values.map { it.toJson() }).toString()).apply()
    }

    private fun randomToken(bytes: Int): String {
        val b = ByteArray(bytes).also { rnd.nextBytes(it) }
        return Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    }

    companion object {
        private const val KEY_CLIENTS = "clients"
        private const val KEY_LOG = "log"
        private const val LOG_MAX = 60
        private const val UNUSED_EXPIRY_MS = 90L * 24 * 3600 * 1000 // 90 days

        fun sha256(s: String): String = MessageDigest.getInstance("SHA-256")
            .digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }
}
