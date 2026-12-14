package dev.playground.phonedeck

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Parcelable
import android.service.notification.StatusBarNotification
import android.telecom.TelecomManager
import android.telephony.PhoneStateListener
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager
import org.json.JSONObject
import java.util.concurrent.Executor

/**
 * Call state and control.
 *
 * Cellular calls: state comes from TelephonyManager, answer/end go through TelecomManager
 * (needs the "Phone" runtime permissions). Caller names come from the dialer's call
 * notification, which avoids needing call-log access.
 *
 * VoIP calls (WhatsApp, Meet, Signal…): detected from CATEGORY_CALL notifications and
 * controlled by firing that notification's Answer / Decline / Hang up actions.
 */
class CallHub(
    private val context: Context,
    private val handler: Handler,
    private val onChange: () -> Unit,
    private val onError: (String) -> Unit,
) {
    private val telephony = context.getSystemService(TelephonyManager::class.java)
    private val telecom = context.getSystemService(TelecomManager::class.java)
    private val audio = context.getSystemService(AudioManager::class.java)

    private var telState = TelephonyManager.CALL_STATE_IDLE
    private var activeSince = 0L
    private var registered = false
    private var legacyListener: PhoneStateListener? = null
    private var callback: TelephonyCallback? = null

    private var silencedRing: Int? = null
    private var silenced = false

    /** Latest call-style notification (from the dialer or a VoIP app). */
    private data class CallNotif(
        val key: String,
        val pkg: String,
        val name: String?,
        val answer: PendingIntent?,
        val decline: PendingIntent?,
        val hangup: PendingIntent?,
        val postedAt: Long,
    )
    private val notifs = LinkedHashMap<String, CallNotif>()

    fun has(permission: String) =
        context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    val canReadState get() = Build.VERSION.SDK_INT < 31 || has(Manifest.permission.READ_PHONE_STATE)
    val canAnswer get() = has(Manifest.permission.ANSWER_PHONE_CALLS)
    val canEnd get() = Build.VERSION.SDK_INT >= 28 && has(Manifest.permission.ANSWER_PHONE_CALLS)

    @SuppressLint("MissingPermission")
    fun start() {
        if (registered || telephony == null) return
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                if (!has(Manifest.permission.READ_PHONE_STATE)) return
                val cb = object : TelephonyCallback(), TelephonyCallback.CallStateListener {
                    override fun onCallStateChanged(state: Int) = onTelState(state)
                }
                val exec = Executor { handler.post(it) }
                telephony.registerTelephonyCallback(exec, cb)
                callback = cb
            } else {
                @Suppress("DEPRECATION")
                val l = object : PhoneStateListener() {
                    @Deprecated("Deprecated in Java")
                    override fun onCallStateChanged(state: Int, phoneNumber: String?) = onTelState(state)
                }
                @Suppress("DEPRECATION")
                telephony.listen(l, PhoneStateListener.LISTEN_CALL_STATE)
                legacyListener = l
            }
            registered = true
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < 31 || has(Manifest.permission.READ_PHONE_STATE)) onTelState(telephony.callState)
        } catch (e: SecurityException) {
            registered = false
        }
    }

    fun stop() {
        try {
            callback?.let { if (Build.VERSION.SDK_INT >= 31) telephony?.unregisterTelephonyCallback(it) }
            @Suppress("DEPRECATION")
            legacyListener?.let { telephony?.listen(it, PhoneStateListener.LISTEN_NONE) }
        } catch (_: Exception) {}
        callback = null
        legacyListener = null
        registered = false
    }

    /** Re-check permissions (called when the user returns from granting them). */
    fun refresh() {
        if (!registered) start()
        onChange()
    }

    private fun onTelState(state: Int) {
        if (state == TelephonyManager.CALL_STATE_OFFHOOK && telState != TelephonyManager.CALL_STATE_OFFHOOK) {
            activeSince = System.currentTimeMillis()
        }
        if (state == TelephonyManager.CALL_STATE_IDLE) {
            activeSince = 0
            restoreRinger()
        }
        telState = state
        onChange()
    }

    // ───── Notifications ─────

    fun onNotificationPosted(sbn: StatusBarNotification) {
        val n = sbn.notification ?: return
        if (n.category != Notification.CATEGORY_CALL) return
        // Only live calls: incoming (full-screen intent) or ongoing. Skips missed-call notices.
        val live = n.flags and Notification.FLAG_ONGOING_EVENT != 0 || n.fullScreenIntent != null
        if (!live) return
        val extras = n.extras
        val person = if (Build.VERSION.SDK_INT >= 28) {
            @Suppress("DEPRECATION")
            (extras.getParcelable<Parcelable>("android.callPerson") as? android.app.Person)?.name?.toString()
        } else null
        val name = person ?: extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()

        // Android 12+ CallStyle exposes the intents directly; otherwise match action labels.
        @Suppress("DEPRECATION")
        fun extraIntent(key: String) = extras.getParcelable<Parcelable>(key) as? PendingIntent
        fun action(regex: Regex) = n.actions?.firstOrNull { a -> a.title?.toString()?.let { regex.containsMatchIn(it) } == true }?.actionIntent

        val answer = extraIntent("android.answerIntent") ?: action(ANSWER)
        val decline = extraIntent("android.declineIntent") ?: action(DECLINE)
        val hangup = extraIntent("android.hangUpIntent") ?: action(HANGUP)

        notifs.remove(sbn.key)
        notifs[sbn.key] = CallNotif(sbn.key, sbn.packageName, name, answer, decline, hangup, System.currentTimeMillis())
        if (activeSince == 0L && answer == null && hangup != null) activeSince = System.currentTimeMillis()
        onChange()
    }

    fun onNotificationRemoved(sbn: StatusBarNotification) {
        if (notifs.remove(sbn.key) != null) {
            if (notifs.isEmpty() && telState == TelephonyManager.CALL_STATE_IDLE) {
                activeSince = 0
                restoreRinger()
            }
            onChange()
        }
    }

    private fun latestNotif(): CallNotif? = notifs.values.lastOrNull()

    // ───── State ─────

    private fun stateName(): String {
        when (telState) {
            TelephonyManager.CALL_STATE_RINGING -> return "ringing"
            TelephonyManager.CALL_STATE_OFFHOOK -> return "active"
        }
        val n = latestNotif() ?: return "idle"
        return when {
            n.answer != null -> "ringing"
            n.hangup != null || n.decline != null -> "active"
            else -> "idle"
        }
    }

    fun toJson(): JSONObject {
        val state = stateName()
        val n = latestNotif()
        return JSONObject().apply {
            put("state", state)
            if (state != "idle") {
                n?.name?.let { put("name", it) }
                if (state == "active") put("since", if (activeSince > 0) activeSince else System.currentTimeMillis())
                put("muted", audio.isMicrophoneMute)
                put("speaker", speakerOn())
                put("silenced", silenced)
                put("voip", telState == TelephonyManager.CALL_STATE_IDLE)
            }
        }
    }

    // ───── Commands ─────

    @SuppressLint("MissingPermission")
    fun command(action: String, on: Boolean?) {
        try {
            when (action) {
                "answer" -> answer()
                "decline" -> if (!endCellular()) fire(latestNotif()?.decline ?: latestNotif()?.hangup, "decline")
                "end" -> if (!endCellular()) fire(latestNotif()?.hangup ?: latestNotif()?.decline, "hang up")
                "silence" -> silence()
                "mute" -> audio.isMicrophoneMute = on ?: !audio.isMicrophoneMute
                "speaker" -> setSpeaker(on ?: !speakerOn())
            }
        } catch (e: SecurityException) {
            onError("Grant the Phone permission in Phone Deck Bridge")
        } catch (e: Exception) {
            onError("Call action failed: ${e.message}")
        }
        handler.postDelayed({ onChange() }, 150)
    }

    @SuppressLint("MissingPermission")
    private fun answer() {
        if (telState == TelephonyManager.CALL_STATE_RINGING) {
            if (!canAnswer) { onError("Grant “Answer calls” in Phone Deck Bridge"); return }
            telecom.acceptRingingCall()
            return
        }
        fire(latestNotif()?.answer, "answer")
    }

    @SuppressLint("MissingPermission")
    private fun endCellular(): Boolean {
        if (telState == TelephonyManager.CALL_STATE_IDLE) return false
        if (!canEnd) {
            onError(if (Build.VERSION.SDK_INT < 28) "Hanging up needs Android 9+" else "Grant “Answer calls” in Phone Deck Bridge")
            return true
        }
        @Suppress("DEPRECATION")
        telecom.endCall()
        return true
    }

    private fun fire(pi: PendingIntent?, what: String) {
        if (pi == null) { onError("This call doesn't offer a way to $what from outside the app"); return }
        try { pi.send() } catch (e: PendingIntent.CanceledException) { onError("The call app refused to $what") }
    }

    @SuppressLint("MissingPermission")
    private fun silence() {
        silenced = true
        try { telecom.silenceRinger() } catch (_: SecurityException) { /* needs MODIFY_PHONE_STATE */ }
        // Fallback that works everywhere: mute the ring stream until the call ends.
        if (silencedRing == null) {
            silencedRing = audio.getStreamVolume(AudioManager.STREAM_RING)
            try { audio.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_MUTE, 0) } catch (_: SecurityException) {}
        }
    }

    private fun restoreRinger() {
        silenced = false
        val prev = silencedRing ?: return
        silencedRing = null
        try {
            audio.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_UNMUTE, 0)
            if (prev > 0) audio.setStreamVolume(AudioManager.STREAM_RING, prev, 0)
        } catch (_: SecurityException) {}
    }

    private fun speakerOn(): Boolean = if (Build.VERSION.SDK_INT >= 31) {
        audio.communicationDevice?.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
    } else {
        @Suppress("DEPRECATION")
        audio.isSpeakerphoneOn
    }

    private fun setSpeaker(on: Boolean) {
        if (Build.VERSION.SDK_INT >= 31) {
            if (on) {
                val spk = audio.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
                if (spk == null || !audio.setCommunicationDevice(spk)) onError("Couldn't switch to speaker")
            } else {
                audio.clearCommunicationDevice()
            }
        } else {
            @Suppress("DEPRECATION")
            audio.isSpeakerphoneOn = on
        }
    }

    companion object {
        private val ANSWER = Regex("answer|accept|pick ?up|स्वीकार|接听", RegexOption.IGNORE_CASE)
        private val DECLINE = Regex("decline|reject|dismiss|ignore|अस्वीकार|拒绝", RegexOption.IGNORE_CASE)
        private val HANGUP = Regex("hang ?up|end call|^end$|leave|挂断", RegexOption.IGNORE_CASE)
    }
}
