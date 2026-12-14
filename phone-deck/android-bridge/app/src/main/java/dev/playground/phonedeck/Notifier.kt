package dev.playground.phonedeck

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build

/** Pairing prompts (heads-up) and the "apps connected" indicator. */
object Notifier {
    private const val CH_PAIR = "pairing"
    private const val CH_CONNECTED = "connected"
    private const val ID_PAIR = 100
    private const val ID_CONNECTED = 101

    private fun nm(c: Context) = c.getSystemService(NotificationManager::class.java)

    fun canPost(c: Context) = Build.VERSION.SDK_INT < 33 ||
        c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun ensureChannels(c: Context) {
        val nm = nm(c)
        if (nm.getNotificationChannel(CH_PAIR) == null) {
            nm.createNotificationChannel(NotificationChannel(CH_PAIR, "Access requests", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "An app is asking to control media, volume or calls"
            })
        }
        if (nm.getNotificationChannel(CH_CONNECTED) == null) {
            nm.createNotificationChannel(NotificationChannel(CH_CONNECTED, "Connected apps", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Shown while an app is connected to the bridge"
                setShowBadge(false)
            })
        }
    }

    private fun flags() = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    fun showPairRequest(c: Context, req: SecurityGate.PairRequest) {
        if (!canPost(c)) return
        ensureChannels(c)
        val open = PendingIntent.getActivity(c, 1,
            Intent(c, ApprovalActivity::class.java).putExtra(ApprovalActivity.EXTRA_ID, req.id)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP), flags())
        val deny = PendingIntent.getBroadcast(c, 2,
            Intent(c, DeckReceiver::class.java).setAction(DeckReceiver.ACTION_DENY).putExtra(ApprovalActivity.EXTRA_ID, req.id), flags())
        val n = Notification.Builder(c, CH_PAIR)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("“${req.name}” wants access")
            .setContentText("Code ${formatCode(req.code)} · ${req.origin ?: "local app"} — tap to review")
            .setCategory(Notification.CATEGORY_RECOMMENDATION)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open)
            .setAutoCancel(true)
            .setTimeoutAfter(SecurityGate.PAIR_TIMEOUT_MS)
            // Deliberately no "Allow" action: approving requires seeing the code and scopes.
            .addAction(Notification.Action.Builder(null, "Deny", deny).build())
            .build()
        nm(c).notify(ID_PAIR, n)
    }

    fun cancelPairRequest(c: Context) = nm(c).cancel(ID_PAIR)

    fun updateConnected(c: Context, names: List<String>) {
        if (names.isEmpty() || !canPost(c)) { nm(c).cancel(ID_CONNECTED); return }
        ensureChannels(c)
        val open = PendingIntent.getActivity(c, 3, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags())
        val pause = PendingIntent.getBroadcast(c, 4, Intent(c, DeckReceiver::class.java).setAction(DeckReceiver.ACTION_PAUSE), flags())
        val n = Notification.Builder(c, CH_CONNECTED)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(if (names.size == 1) "${names[0]} is connected" else "${names.size} apps are connected")
            .setContentText(if (names.size == 1) "It can control this phone within the access you granted" else names.joinToString())
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, "Disconnect for 15 min", pause).build())
            .build()
        nm(c).notify(ID_CONNECTED, n)
    }

    fun formatCode(code: String) = if (code.length == 6) code.substring(0, 3) + " " + code.substring(3) else code
}
