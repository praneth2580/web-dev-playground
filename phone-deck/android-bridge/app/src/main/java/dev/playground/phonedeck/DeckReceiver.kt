package dev.playground.phonedeck

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Notification actions. Not exported: only our own PendingIntents can reach it. */
class DeckReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Deck.init(context)
        when (intent.action) {
            ACTION_DENY -> intent.getStringExtra(ApprovalActivity.EXTRA_ID)?.let { Deck.resolvePairing(it, false, emptySet()) }
            ACTION_PAUSE -> Deck.pause(15)
        }
    }

    companion object {
        const val ACTION_DENY = "dev.playground.phonedeck.DENY"
        const val ACTION_PAUSE = "dev.playground.phonedeck.PAUSE"
    }
}
