package dev.playground.phonedeck

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.text.InputType
import android.text.format.DateUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast

/** Bridge home: status, permissions, approved apps, security options and the activity log. */
class MainActivity : Activity() {
    private lateinit var prefs: Prefs
    private lateinit var status: TextView
    private lateinit var statusAction: Button
    private lateinit var pendingBox: LinearLayout
    private lateinit var appsBox: LinearLayout
    private lateinit var logBox: LinearLayout
    private val permissionRows = mutableListOf<() -> Unit>()
    private val onDeckChange: () -> Unit = { refresh() }

    private val bg = Color.BLACK
    private val surface = Color.parseColor("#111113")
    private val fg = Color.parseColor("#EDEDEE")
    private val muted = Color.parseColor("#8A8A92")
    private val faint = Color.parseColor("#5A5A62")
    private val accent = Color.parseColor("#BEF264")
    private val ok = Color.parseColor("#22C55E")
    private val bad = Color.parseColor("#F43F5E")
    private val warn = Color.parseColor("#F59E0B")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Deck.init(this)
        prefs = Prefs(this)
        window.statusBarColor = bg
        window.navigationBarColor = bg

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(36), dp(20), dp(40))
        }
        setContentView(ScrollView(this).apply {
            setBackgroundColor(bg)
            isFillViewport = true
            addView(root)
        })
        root.setOnApplyWindowInsetsListener { v, insets ->
            @Suppress("DEPRECATION")
            v.setPadding(dp(20), dp(20) + insets.systemWindowInsetTop, dp(20), dp(32) + insets.systemWindowInsetBottom)
            insets
        }

        root.addView(label("Phone Deck Bridge", 28f, fg, bold = true))
        root.addView(label("Lets apps you approve control media, volume and calls on this phone. " +
            "It only listens on 127.0.0.1 — nothing outside the phone can reach it.", 14f, muted).top(6))
        status = label("", 14f, fg)
        statusAction = button("Resume", primary = false) { Deck.resume() }
        root.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(status, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(statusAction, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = dp(10) })
        }).top(14))

        pendingBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(pendingBox)

        // ── Permissions ──
        root.addView(heading("Permissions"))
        permissionRow(root, "Notification access", "Required. Lets the bridge see and control every app's media session and read caller names.",
            { Deck.hasNotificationAccess(this) }, "Open") {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        root.addView(label("Greyed-out switch? Android 13+ restricts sideloaded apps: open App info → ⋮ → “Allow restricted settings”, then try again.",
            12.5f, muted).apply { setPadding(dp(4), 0, dp(4), 0) }.top(6))
        root.addView(button("App info", primary = false) {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }.top(6))
        if (Build.VERSION.SDK_INT >= 33) {
            permissionRow(root, "Notifications", "Needed to ask you when an app requests access, and to show which apps are connected.",
                { Notifier.canPost(this) }, "Grant") {
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 2)
            }
        }
        permissionRow(root, "Phone", "Detect incoming calls, answer, decline and hang up.",
            { has(Manifest.permission.READ_PHONE_STATE) && has(Manifest.permission.ANSWER_PHONE_CALLS) }, "Grant") {
            requestPermissions(arrayOf(Manifest.permission.READ_PHONE_STATE, Manifest.permission.ANSWER_PHONE_CALLS), 1)
        }
        permissionRow(root, "Do Not Disturb access", "Optional. Needed for Silent mode and muting the ringer.",
            { getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted }, "Open") {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        }
        permissionRow(root, "Unrestricted battery", "Recommended. Stops Android from freezing the bridge while the screen is off.",
            { getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName) }, "Allow") {
            @Suppress("BatteryLife")
            startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
        }

        // ── Phone Deck web app ──
        root.addView(heading("Phone Deck web app"))
        root.addView(button("Open Phone Deck", primary = true) { openPwa() }.top(10))
        root.addView(label("Opens the web app with a one-time link (valid 2 minutes) that pairs it with full access. " +
            "Other apps request access themselves — you'll be asked to approve each one.", 12.5f, muted)
            .apply { setPadding(dp(4), 0, dp(4), 0) }.top(8))

        // ── Automation ──
        root.addView(heading("Tasker & MacroDroid"))
        root.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(label("Run Phone Deck actions from automations — e.g. pause music when you leave the car, " +
                "set media volume to 60% when Bluetooth connects, or answer calls from a button.", 14f, fg))
            addView(label("• Tasker: Task → + → Plugin → Phone Deck Bridge\n" +
                "• MacroDroid: Actions → + → Third-party plugins → Phone Deck Bridge\n" +
                "• Automate: Plug-in action block → Phone Deck Bridge", 13.5f, muted).top(10))
            addView(label("Pick an action and tap Save. The first time, you approve the automation app here and choose " +
                "what it may control; it then appears under Approved apps, where you can change or revoke it.", 12.5f, muted).top(10))
        }).top(10))

        // ── Approved apps ──
        root.addView(heading("Approved apps"))
        appsBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(appsBox)

        // ── Security ──
        root.addView(heading("Security"))
        root.addView(switchRow("Allow new access requests",
            "When off, only apps you've already approved can connect.", prefs.allowPairing) {
            prefs.allowPairing = it
            Deck.store.log(if (it) "New access requests turned on" else "New access requests turned off")
            refresh()
        })
        root.addView(switchRow("Show “connected” notification",
            "An ongoing notification names every app currently connected, with a Disconnect button.", prefs.connectedNotice) {
            prefs.connectedNotice = it
        })
        root.addView(button("Disconnect everything for 15 min", primary = false) { Deck.pause(15) }.top(10))

        // ── Activity ──
        root.addView(heading("Activity"))
        logBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(card(logBox).top(10))
        root.addView(button("Clear activity log", primary = false) { Deck.store.clearLog(); refresh() }.top(8))

        // ── Advanced ──
        root.addView(heading("Advanced"))
        val urlField = field("Phone Deck web app URL", prefs.pwaUrl, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        val portField = field("Port", prefs.port.toString(), InputType.TYPE_CLASS_NUMBER)
        root.addView(urlField.first)
        root.addView(portField.first)
        root.addView(button("Save", primary = false) {
            val port = portField.second.text.toString().toIntOrNull()
            if (port == null || port !in 1024..65535) { toast("Port must be 1024–65535"); return@button }
            val url = urlField.second.text.toString().trim().ifEmpty { Prefs.DEFAULT_URL }
            if (Prefs.originOf(url) == null) { toast("Enter a full URL, e.g. https://…"); return@button }
            val portChanged = port != prefs.port
            prefs.pwaUrl = url
            prefs.port = port
            if (portChanged) Deck.restartServer()
            toast("Saved")
            refresh()
        }.top(10))
    }

    override fun onResume() {
        super.onResume()
        Deck.uiVisible = true
        Deck.listeners += onDeckChange
        if (Deck.hasNotificationAccess(this) && !Deck.running) {
            // Access granted but the system hasn't (re)bound us yet — e.g. right after an update.
            NotificationListenerService.requestRebind(ComponentName(this, DeckListenerService::class.java))
        }
        Deck.refreshPermissions()
        refresh()
    }

    override fun onPause() {
        super.onPause()
        Deck.uiVisible = false
        Deck.listeners -= onDeckChange
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        Deck.refreshPermissions()
        refresh()
    }

    private fun refresh() {
        permissionRows.forEach { it() }
        statusAction.visibility = if (Deck.paused) View.VISIBLE else View.GONE
        val (text, color) = when {
            !Deck.hasNotificationAccess(this) -> "● Not running — grant Notification access below." to bad
            !Deck.running -> "● Starting…" to warn
            Deck.lastError != null -> "● ${Deck.lastError}" to bad
            Deck.paused -> "● Paused — apps can't connect until " +
                DateUtils.formatDateTime(this, Deck.pausedUntil, DateUtils.FORMAT_SHOW_TIME) to warn
            else -> {
                val n = Deck.connected.size
                "● Running on 127.0.0.1:${prefs.port} · " + (if (n == 0) "no apps connected" else "$n connected") to ok
            }
        }
        status.text = text
        status.setTextColor(color)
        renderPending()
        renderApps()
        renderLog()
    }

    private fun renderPending() {
        pendingBox.removeAllViews()
        val req = Deck.pendingRequest ?: return
        pendingBox.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(label("Access request waiting", 12f, warn, bold = true))
            addView(label("“${req.name}” · ${req.origin ?: "local app"}", 15f, fg, bold = true).top(4))
            addView(button("Review", primary = true) {
                startActivity(Intent(this@MainActivity, ApprovalActivity::class.java).putExtra(ApprovalActivity.EXTRA_ID, req.id))
            }.top(10))
        }).top(12))
    }

    private fun renderApps() {
        appsBox.removeAllViews()
        val apps = Deck.store.all()
        if (apps.isEmpty()) {
            appsBox.addView(label("No apps approved yet.", 14f, muted).apply { setPadding(dp(4), 0, 0, 0) }.top(10))
            return
        }
        val live = Deck.connected.mapNotNull { it.session?.id }.toSet()
        for (a in apps) {
            val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            body.addView(LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                addView(label(a.name, 16f, fg, bold = true), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                if (a.id in live) addView(label("● Connected", 12f, ok, bold = true))
            })
            val where = when {
                a.origin == null -> "Local app on this phone"
                a.origin.startsWith(Automation.ORIGIN_PREFIX) -> "Automation · " + a.origin.removePrefix(Automation.ORIGIN_PREFIX)
                else -> a.origin
            }
            body.addView(label(where, 13f, muted, mono = true).top(2))
            body.addView(label("Approved " + DateUtils.getRelativeTimeSpanString(a.createdAt) +
                " · last used " + DateUtils.getRelativeTimeSpanString(a.lastSeen), 12f, faint).top(2))
            for (scope in Scope.entries) {
                body.addView(CheckBox(this).apply {
                    text = scope.title
                    setTextColor(fg)
                    isChecked = scope in a.scopes
                    buttonTintList = android.content.res.ColorStateList.valueOf(accent)
                    setOnCheckedChangeListener { _, on ->
                        val next = Deck.store.get(a.id)?.scopes?.toMutableSet() ?: return@setOnCheckedChangeListener
                        if (on) next += scope else next -= scope
                        Deck.setScopes(a.id, next)
                    }
                })
            }
            body.addView(button("Revoke access", primary = false) {
                Deck.revoke(a.id)
                toast("Revoked ${a.name}")
            }.apply { setTextColor(bad) }.top(6))
            appsBox.addView(card(body).top(10))
        }
        if (apps.size > 1) appsBox.addView(button("Revoke all apps", primary = false) { Deck.revokeAll() }.apply { setTextColor(bad) }.top(10))
    }

    private fun renderLog() {
        logBox.removeAllViews()
        val events = Deck.store.events().take(15)
        if (events.isEmpty()) {
            logBox.addView(label("Nothing yet.", 13f, muted))
            return
        }
        events.forEachIndexed { i, (t, text) ->
            logBox.addView(label(DateUtils.formatDateTime(this, t, DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_ABBREV_MONTH),
                11f, faint, mono = true).apply { if (i > 0) top(10) })
            logBox.addView(label(text, 13.5f, fg))
        }
    }

    private fun openPwa() {
        val link = Deck.pairingLink()
        if (link == null) { toast("Set a valid web app URL under Advanced"); return }
        if (!Deck.running) toast("The bridge isn't running yet — grant Notification access first")
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            toast("No browser found")
        }
    }

    // ───── Tiny view helpers ─────

    private fun has(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun permissionRow(root: LinearLayout, title: String, desc: String, granted: () -> Boolean, action: String, onClick: () -> Unit) {
        val state = label("", 12f, muted, bold = true)
        val btn = button(action, primary = false) { onClick() }
        val texts = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(label(title, 16f, fg, bold = true))
            addView(label(desc, 13f, muted).top(2))
            addView(state.top(6))
        }
        root.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(btn, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = dp(12) })
        }).top(10))
        permissionRows += {
            val g = granted()
            state.text = if (g) "✓ Granted" else "✕ Not granted"
            state.setTextColor(if (g) ok else bad)
            btn.visibility = if (g) View.GONE else View.VISIBLE
        }
    }

    private fun switchRow(title: String, desc: String, checked: Boolean, onChange: (Boolean) -> Unit): View {
        @Suppress("UseSwitchCompatOrMaterialCode")
        val sw = Switch(this).apply {
            isChecked = checked
            thumbTintList = android.content.res.ColorStateList.valueOf(fg)
            trackTintList = android.content.res.ColorStateList(
                arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(accent, Color.parseColor("#3A3A40")))
            setOnCheckedChangeListener { _, on -> onChange(on) }
        }
        return card(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            addView(LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                addView(label(title, 16f, fg, bold = true))
                addView(label(desc, 13f, muted).top(2))
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(sw, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = dp(12) })
        }).top(10)
    }

    private fun label(s: String, size: Float, color: Int, bold: Boolean = false, mono: Boolean = false) = TextView(this).apply {
        text = s
        setTextColor(color)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
        typeface = when {
            mono && bold -> Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            mono -> Typeface.MONOSPACE
            bold -> Typeface.DEFAULT_BOLD
            else -> Typeface.DEFAULT
        }
        setLineSpacing(0f, 1.15f)
    }

    private fun heading(s: String) = label(s.uppercase(), 12f, faint, bold = true).apply { letterSpacing = 0.1f }.top(28)

    private fun card(child: View) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(14), dp(16), dp(14))
        background = GradientDrawable().apply {
            cornerRadius = dp(18).toFloat()
            setColor(surface)
            setStroke(dp(1), Color.parseColor("#1F1F22"))
        }
        addView(child)
    }

    private fun button(s: String, primary: Boolean, onClick: () -> Unit) = Button(this).apply {
        text = s
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (primary) Color.BLACK else fg)
        minHeight = dp(if (primary) 56 else 44)
        stateListAnimator = null
        setPadding(dp(18), 0, dp(18), 0)
        background = GradientDrawable().apply {
            cornerRadius = dp(28).toFloat()
            setColor(if (primary) accent else Color.parseColor("#1D1D20"))
        }
        setOnClickListener { onClick() }
    }

    private fun field(title: String, value: String, type: Int): Pair<View, EditText> {
        val edit = EditText(this).apply {
            setText(value)
            inputType = type
            setTextColor(fg)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = Typeface.MONOSPACE
            setPadding(dp(14), dp(12), dp(14), dp(12))
            background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                setColor(surface)
                setStroke(dp(1), Color.parseColor("#26262A"))
            }
        }
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(label(title, 12f, muted, bold = true))
            addView(edit, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(6) })
        }.top(12)
        return wrap to edit
    }

    private fun <T : View> T.top(v: Int): T {
        val lp = (layoutParams as? ViewGroup.MarginLayoutParams) ?: LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        lp.topMargin = dp(v)
        layoutParams = lp
        return this
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_SHORT).show()
}
