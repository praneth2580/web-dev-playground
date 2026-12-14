package dev.playground.phonedeck

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * "Allow <app> to control this phone?" — shows who is asking, the verification code the app must
 * also display, and lets the user choose which scopes to grant.
 *
 * Tapjacking protection: touches are ignored while another app's window covers this one, and on
 * Android 12+ other apps' overlays are hidden entirely while it is showing.
 */
class ApprovalActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private var requestId: String? = null
    private lateinit var countdown: TextView
    private val boxes = mutableMapOf<Scope, CheckBox>()
    private val onDeckChange: () -> Unit = { if (Deck.pendingRequest?.id != requestId) finishExpired() }

    private val fg = Color.parseColor("#EDEDEE")
    private val muted = Color.parseColor("#8A8A92")
    private val accent = Color.parseColor("#BEF264")
    private val warn = Color.parseColor("#F59E0B")
    private val danger = Color.parseColor("#F43F5E")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Deck.init(this)
        if (Build.VERSION.SDK_INT >= 31) window.setHideOverlayWindows(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) // no screenshots / screen recording of the code
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK
        render()
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        render()
    }

    override fun onResume() {
        super.onResume()
        Deck.listeners += onDeckChange
        tick()
    }

    override fun onPause() {
        super.onPause()
        Deck.listeners -= onDeckChange
        ui.removeCallbacksAndMessages(null)
    }

    private fun render() {
        requestId = intent.getStringExtra(EXTRA_ID)
        val req = Deck.pendingRequest?.takeIf { requestId == null || it.id == requestId }
        if (req == null) { finishExpired(); return }
        requestId = req.id

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(40), dp(24), dp(32))
            filterTouchesWhenObscured = true
        }
        setContentView(ScrollView(this).apply {
            setBackgroundColor(Color.BLACK)
            isFillViewport = true
            filterTouchesWhenObscured = true
            addView(root)
        })

        root.addView(text("Allow access?", 28f, fg, bold = true))
        root.addView(text("An app is asking to control this phone through Phone Deck Bridge.", 14f, muted).top(6))

        // Who is asking — the name is self-declared, the origin is what the browser reported.
        root.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(text("CALLS ITSELF", 11f, muted, bold = true))
            addView(text("“${req.name}”", 19f, fg, bold = true).top(2))
            addView(text("FROM", 11f, muted, bold = true).top(12))
            val (where, color, note) = describeOrigin(req.origin)
            addView(text(where, 15f, color, bold = true, mono = true).top(2))
            if (note != null) addView(text(note, 12.5f, color).top(4))
        }).top(18))

        // Verification code (defeats a different app racing to get approved at the same moment).
        root.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            addView(text("Only allow if the app shows this same code", 13f, muted).apply { gravity = Gravity.CENTER })
            addView(text(Notifier.formatCode(req.code), 40f, accent, bold = true, mono = true).apply {
                gravity = Gravity.CENTER
                letterSpacing = 0.12f
            }.top(6))
        }).top(12))

        root.addView(text("ACCESS REQUESTED", 11f, muted, bold = true).top(22))
        boxes.clear()
        for (scope in Scope.entries.filter { it in req.scopes }) {
            val box = CheckBox(this).apply {
                isChecked = true
                buttonTintList = android.content.res.ColorStateList.valueOf(accent)
                filterTouchesWhenObscured = true
                text = scope.title
                setTextColor(fg)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
                setTypeface(typeface, Typeface.BOLD)
            }
            boxes[scope] = box
            root.addView(box.top(6))
            root.addView(text(scope.detail + if (scope == Scope.CALLS) " — includes who is calling you." else "", 13f, muted)
                .apply { setPadding(dp(32), 0, 0, 0) })
        }

        countdown = text("", 13f, muted).apply { gravity = Gravity.CENTER }
        root.addView(countdown.top(22))

        val deny = button("Deny", Color.parseColor("#1D1D20"), fg) { decide(false) }
        val allow = button("Allow", accent, Color.BLACK) { decide(true) }
        root.addView(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(deny, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(allow, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = dp(12) })
        }.top(12))
        root.addView(text("You can change or revoke access at any time in Phone Deck Bridge.", 12f, muted)
            .apply { gravity = Gravity.CENTER }.top(14))
    }

    private fun describeOrigin(origin: String?): Triple<String, Int, String?> {
        if (origin == null) {
            return Triple("An app on this phone", warn,
                "Local apps can't be identified reliably. Only allow this if you just started pairing from an app you trust.")
        }
        val host = origin.substringAfter("://").substringBefore(':')
        val local = host == "localhost" || host == "127.0.0.1" || host == "[::1]"
        return when {
            origin.startsWith("https://") -> Triple(origin, fg, "Website address verified by your browser.")
            local -> Triple(origin, warn, "A page served from this device (development server).")
            else -> Triple(origin, danger, "Not a secure (https) website — its identity can't be trusted.")
        }
    }

    private fun decide(allow: Boolean) {
        val id = requestId ?: return finish()
        val scopes = boxes.filterValues { it.isChecked }.keys
        if (allow && scopes.isEmpty()) {
            countdown.text = "Choose at least one kind of access, or tap Deny."
            countdown.setTextColor(warn)
            return
        }
        Deck.resolvePairing(id, allow, scopes)
        finish()
    }

    private fun tick() {
        val req = Deck.pendingRequest
        if (req == null || req.id != requestId) { finishExpired(); return }
        if (::countdown.isInitialized && boxes.isNotEmpty()) {
            val left = ((req.expires - System.currentTimeMillis()) / 1000).coerceAtLeast(0)
            if (countdown.currentTextColor != warn) countdown.text = "Expires in $left s"
        }
        ui.postDelayed({ tick() }, 500)
    }

    private fun finishExpired() {
        if (isFinishing) return
        android.widget.Toast.makeText(this, "This request is no longer active", android.widget.Toast.LENGTH_SHORT).show()
        finish()
    }

    // ───── View helpers ─────

    private fun text(s: String, size: Float, color: Int, bold: Boolean = false, mono: Boolean = false) = TextView(this).apply {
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

    private fun card(child: View) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(14), dp(16), dp(14))
        background = GradientDrawable().apply {
            cornerRadius = dp(18).toFloat()
            setColor(Color.parseColor("#111113"))
            setStroke(dp(1), Color.parseColor("#1F1F22"))
        }
        addView(child)
    }

    private fun button(s: String, bg: Int, color: Int, onClick: () -> Unit) = Button(this).apply {
        text = s
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(color)
        minHeight = dp(56)
        stateListAnimator = null
        filterTouchesWhenObscured = true
        background = GradientDrawable().apply { cornerRadius = dp(28).toFloat(); setColor(bg) }
        setOnClickListener { onClick() }
    }

    private fun <T : View> T.top(v: Int): T {
        val lp = (layoutParams as? ViewGroup.MarginLayoutParams) ?: LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        lp.topMargin = dp(v)
        layoutParams = lp
        return this
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    companion object {
        const val EXTRA_ID = "request_id"
    }
}
