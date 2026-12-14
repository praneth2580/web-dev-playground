package dev.playground.phonedeck

import android.app.Activity
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.CheckBox
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast

/**
 * Plugin editor opened by Tasker / MacroDroid ("Plugin → Phone Deck"). Pick an action, optionally
 * a stream / level, tap Save: the host stores the signed result and runs it from any task or macro.
 *
 * The first time a host opens it, the user approves that host and chooses its scopes — the same
 * model as web apps, visible and revocable under Approved apps in the bridge.
 */
class AutomationActivity : Activity() {
    private var hostPkg: String? = null
    private var hostLabel = "This app"
    private var selected: Automation.Action? = null
    private var stream = "music"
    private var percent = 50
    private lateinit var scroll: ScrollView
    private var shown = "" // which screen is showing; scroll position is only kept within the same one

    private val bg = Color.BLACK
    private val fg = Color.parseColor("#EDEDEE")
    private val muted = Color.parseColor("#8A8A92")
    private val faint = Color.parseColor("#5A5A62")
    private val accent = Color.parseColor("#BEF264")
    private val surface = Color.parseColor("#111113")
    private val line = Color.parseColor("#1F1F22")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Deck.init(this)
        if (Build.VERSION.SDK_INT >= 31) window.setHideOverlayWindows(true) // no tapjacking of "Allow"
        window.statusBarColor = bg
        window.navigationBarColor = bg
        setResult(RESULT_CANCELED)

        // startActivityForResult tells us reliably which app opened us.
        hostPkg = callingActivity?.packageName ?: callingPackage
        hostPkg?.let { pkg ->
            hostLabel = try {
                packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString().take(40)
            } catch (_: Exception) { pkg }
        }
        Automation.fromBundle(intent.getBundleExtra(Automation.EXTRA_BUNDLE))?.first?.let { old ->
            selected = Automation.action(old.action)
            old.stream?.let { stream = it }
            old.percent?.let { percent = it }
        }
        render()
    }

    private val origin get() = Automation.ORIGIN_PREFIX + hostPkg
    private fun host() = hostPkg?.let { Deck.store.automationHost(origin) }

    private fun render() {
        val host = host()
        val screen = when { hostPkg == null -> "help"; host == null -> "approve"; else -> "picker" }
        val keepY = if (::scroll.isInitialized && screen == shown) scroll.scrollY else 0
        shown = screen
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(20))
            filterTouchesWhenObscured = true
        }
        scroll = ScrollView(this).apply {
            setBackgroundColor(bg)
            filterTouchesWhenObscured = true
            addView(content)
        }
        val bottom = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(10), dp(20), dp(18))
            setBackgroundColor(Color.parseColor("#0A0A0B"))
            filterTouchesWhenObscured = true
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
            addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
            addView(bottom, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        })
        content.setOnApplyWindowInsetsListener { v, insets ->
            @Suppress("DEPRECATION")
            v.setPadding(dp(20), dp(20) + insets.systemWindowInsetTop, dp(20), dp(20))
            insets
        }

        when {
            hostPkg == null -> renderHelp(content, bottom)
            host == null -> renderApprove(content, bottom)
            else -> renderPicker(content, bottom, host)
        }
        scroll.post { scroll.scrollTo(0, keepY) }
    }

    // ───── Opened directly (not from an automation app) ─────

    private fun renderHelp(root: LinearLayout, bottom: LinearLayout) {
        root.addView(text("Phone Deck for Tasker & MacroDroid", 24f, fg, bold = true))
        root.addView(text(HELP, 15f, muted).top(10))
        bottom.addView(button("Close", primary = false) { finish() })
    }

    // ───── First use by this host: approve it ─────

    private fun renderApprove(root: LinearLayout, bottom: LinearLayout) {
        root.addView(text("Allow “$hostLabel” to use Phone Deck?", 24f, fg, bold = true))
        root.addView(text("It will be able to run the Phone Deck actions you set up in it — from any task or macro, " +
            "even when you aren't looking at the screen.", 14.5f, muted).top(8))
        root.addView(card(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(text("APP", 11f, muted, bold = true))
            addView(text(hostLabel, 17f, fg, bold = true).top(2))
            addView(text(hostPkg ?: "", 13f, muted, mono = true).top(2))
            addView(text("Identified by Android — it opened this screen.", 12.5f, muted).top(6))
        }).top(16))

        root.addView(text("WHAT IT MAY DO", 11f, muted, bold = true).top(20))
        val boxes = Scope.entries.associateWith { scope ->
            CheckBox(this).apply {
                isChecked = true
                text = scope.title
                setTextColor(fg)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
                setTypeface(typeface, Typeface.BOLD)
                buttonTintList = ColorStateList.valueOf(accent)
                filterTouchesWhenObscured = true
            }.also {
                root.addView(it.top(6))
                root.addView(text(scope.detail, 13f, muted).apply { setPadding(dp(32), 0, 0, 0) })
            }
        }
        root.addView(text("You can change or revoke this any time in Phone Deck Bridge → Approved apps. " +
            "Revoking stops every Phone Deck action saved in $hostLabel.", 12.5f, faint).top(16))

        bottom.addView(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(button("Cancel", primary = false) { finish() }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(button("Allow", primary = true) {
                val scopes = boxes.filterValues { it.isChecked }.keys
                if (scopes.isEmpty()) { toast("Choose at least one, or tap Cancel"); return@button }
                Deck.store.approveAutomation(hostLabel, origin, scopes)
                render()
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = dp(12) })
        })
    }

    // ───── Pick the action ─────

    private fun renderPicker(root: LinearLayout, bottom: LinearLayout, host: ApprovedClient) {
        root.addView(text("Phone Deck action", 24f, fg, bold = true))
        root.addView(text("For $hostLabel · tap an action, then Save.", 14f, muted).top(4))

        for (scope in Scope.entries) {
            root.addView(text(scope.title.uppercase(), 11f, muted, bold = true).apply { letterSpacing = 0.1f }.top(22))
            if (scope !in host.scopes) {
                root.addView(card(LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    addView(text("$hostLabel isn't allowed to use ${scope.title.lowercase()} actions.", 14f, muted))
                    addView(button("Allow ${scope.title}", primary = false) {
                        Deck.setScopes(host.id, host.scopes + scope)
                        render()
                    }.top(10))
                }).top(8))
                continue
            }
            for (a in Automation.ACTIONS.filter { it.scope == scope }) root.addView(actionRow(a).top(8))
        }

        // Parameters + save, pinned to the bottom so they're always reachable.
        val a = selected?.takeIf { it.scope in host.scopes }
        if (a != null && a.param != Automation.Param.NONE) {
            bottom.addView(text("STREAM", 11f, muted, bold = true))
            bottom.addView(HorizontalScrollView(this).apply {
                isHorizontalScrollBarEnabled = false
                addView(LinearLayout(this@AutomationActivity).apply {
                    orientation = LinearLayout.HORIZONTAL
                    for ((id, title) in Automation.STREAMS) {
                        addView(chip(title, id == stream) { stream = id; render() },
                            LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = dp(8) })
                    }
                })
            }.top(6))
            if (a.param == Automation.Param.STREAM_PERCENT) {
                val value = text("$percent%", 16f, fg, bold = true, mono = true)
                bottom.addView(LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    addView(SeekBar(this@AutomationActivity).apply {
                        max = 100
                        progress = percent
                        progressTintList = ColorStateList.valueOf(accent)
                        thumbTintList = ColorStateList.valueOf(accent)
                        setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                            override fun onProgressChanged(s: SeekBar?, p: Int, fromUser: Boolean) { percent = p; value.text = "$p%" }
                            override fun onStartTrackingTouch(s: SeekBar?) {}
                            override fun onStopTrackingTouch(s: SeekBar?) {}
                        })
                    }, LinearLayout.LayoutParams(0, dp(48), 1f))
                    addView(value, LinearLayout.LayoutParams(dp(64), WRAP_CONTENT))
                }.top(6))
            }
        }
        val summary = a?.let { Automation.blurb(config(host, it)) } ?: "Nothing selected"
        bottom.addView(text(summary, 14f, if (a == null) muted else fg, bold = a != null).top(if (bottom.childCount > 0) 10 else 0))
        bottom.addView(LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(button("Try it", primary = false) {
                val b = bundleFor(host, a ?: return@button toast("Pick an action first")) ?: return@button
                toast(Deck.runAutomation(b) ?: "Done")
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(button("Save", primary = true) {
                val sel = a ?: return@button toast("Pick an action first")
                val b = bundleFor(host, sel) ?: return@button
                setResult(RESULT_OK, Intent()
                    .putExtra(Automation.EXTRA_BUNDLE, b)
                    .putExtra(Automation.EXTRA_BLURB, Automation.blurb(config(host, sel))))
                finish()
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.4f).apply { leftMargin = dp(12) })
        }.top(10))
    }

    private fun config(host: ApprovedClient, a: Automation.Action) = Automation.Config(
        hostId = host.id,
        action = a.id,
        stream = stream.takeIf { a.param != Automation.Param.NONE },
        percent = percent.takeIf { a.param == Automation.Param.STREAM_PERCENT },
    )

    private fun bundleFor(host: ApprovedClient, a: Automation.Action): Bundle? {
        val cfg = config(host, a)
        val sig = Deck.store.signAutomation(host.id, cfg.payload())
        if (sig == null) { toast("Access was revoked — approve $hostLabel again"); render(); return null }
        return Automation.toBundle(cfg, sig)
    }

    private fun actionRow(a: Automation.Action): View {
        val on = selected?.id == a.id
        return TextView(this).apply {
            text = a.title
            setTextColor(if (on) Color.BLACK else fg)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = if (on) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            minHeight = dp(52)
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), 0, dp(16), 0)
            filterTouchesWhenObscured = true
            background = GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                setColor(if (on) accent else surface)
                setStroke(dp(1), if (on) accent else line)
            }
            setOnClickListener { selected = a; render() }
        }
    }

    // ───── View helpers ─────

    private fun chip(s: String, on: Boolean, onClick: () -> Unit) = Button(this).apply {
        text = s
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (on) Color.BLACK else fg)
        minHeight = dp(44)
        minimumHeight = dp(44)
        setPadding(dp(16), 0, dp(16), 0)
        stateListAnimator = null
        filterTouchesWhenObscured = true
        background = GradientDrawable().apply { cornerRadius = dp(22).toFloat(); setColor(if (on) accent else Color.parseColor("#1D1D20")) }
        setOnClickListener { onClick() }
    }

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
            setColor(surface)
            setStroke(dp(1), line)
        }
        addView(child)
    }

    private fun button(s: String, primary: Boolean, onClick: () -> Unit) = Button(this).apply {
        text = s
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (primary) Color.BLACK else fg)
        minHeight = dp(54)
        stateListAnimator = null
        filterTouchesWhenObscured = true
        background = GradientDrawable().apply { cornerRadius = dp(27).toFloat(); setColor(if (primary) accent else Color.parseColor("#1D1D20")) }
        setOnClickListener { onClick() }
    }

    private fun <T : View> T.top(v: Int): T {
        val lp = (layoutParams as? ViewGroup.MarginLayoutParams) ?: LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        lp.topMargin = dp(v)
        layoutParams = lp
        return this
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_SHORT).show()

    companion object {
        const val HELP = "Add Phone Deck actions from your automation app:\n\n" +
            "• Tasker: Task → + → Plugin → Phone Deck Bridge → tap the pencil.\n" +
            "• MacroDroid: Actions → + → search “Plugin” (Third-party plugins) → Phone Deck Bridge.\n" +
            "• Automate: add a “Plug-in action” block → Phone Deck Bridge.\n\n" +
            "Pick an action, tap Save, and it runs whenever your task or macro does. " +
            "The first time, you'll approve the app and choose what it may control."
    }
}
