package dev.playground.phonedeck

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.widget.Toast

/**
 * Runs a Phone Deck action when Tasker / MacroDroid fires it (Locale FIRE_SETTING broadcast).
 *
 * Exported because the host app must be able to reach it. That's why every Bundle is checked
 * against its signature in [Deck.runAutomation]: a broadcast from any other app is ignored.
 */
class AutomationReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Automation.ACTION_FIRE) return
        Deck.init(context)
        val bundle = intent.getBundleExtra(Automation.EXTRA_BUNDLE)
        val app = context.applicationContext

        if (Deck.running) {
            report(app, Deck.runAutomation(bundle))
            return
        }
        // The process may have just been started for this broadcast: ask Android to bind the
        // listener service (which starts the bridge) and try again shortly.
        val pending = goAsync()
        if (Deck.hasNotificationAccess(app)) {
            NotificationListenerService.requestRebind(ComponentName(app, DeckListenerService::class.java))
        }
        Handler(Looper.getMainLooper()).postDelayed({
            try { report(app, Deck.runAutomation(bundle)) } finally { pending.finish() }
        }, 1500)
    }

    private fun report(context: Context, error: String?) {
        if (error != null) Toast.makeText(context, "Phone Deck: $error", Toast.LENGTH_LONG).show()
    }
}
