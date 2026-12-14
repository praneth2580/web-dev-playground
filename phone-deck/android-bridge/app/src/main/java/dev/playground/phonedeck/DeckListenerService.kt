package dev.playground.phonedeck

import android.content.ComponentName
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Bound by Android once "Notification access" is granted. That access is what allows reading
 * and controlling other apps' media sessions, and the binding keeps the bridge process alive.
 */
class DeckListenerService : NotificationListenerService() {

    override fun onListenerConnected() {
        Deck.start(this, ComponentName(this, DeckListenerService::class.java))
        // Pick up a call that was already ringing/ongoing when we connected.
        try { activeNotifications?.forEach { Deck.onNotificationPosted(it) } } catch (_: Exception) {}
    }

    override fun onListenerDisconnected() {
        Deck.stop()
        requestRebind(ComponentName(this, DeckListenerService::class.java))
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        Deck.onNotificationPosted(sbn)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        Deck.onNotificationRemoved(sbn)
    }
}
