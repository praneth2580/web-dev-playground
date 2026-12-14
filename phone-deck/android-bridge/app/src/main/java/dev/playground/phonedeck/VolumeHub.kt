package dev.playground.phonedeck

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.database.ContentObserver
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.provider.Settings
import org.json.JSONObject

/** Every audio stream's level + mute, and the ringer mode. */
class VolumeHub(
    private val context: Context,
    private val handler: Handler,
    private val onChange: () -> Unit,
    private val onError: (String) -> Unit,
) {
    private val audio = context.getSystemService(AudioManager::class.java)
    private val nm = context.getSystemService(NotificationManager::class.java)

    private val streams = linkedMapOf(
        "music" to AudioManager.STREAM_MUSIC,
        "call" to AudioManager.STREAM_VOICE_CALL,
        "ring" to AudioManager.STREAM_RING,
        "notification" to AudioManager.STREAM_NOTIFICATION,
        "alarm" to AudioManager.STREAM_ALARM,
    )

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) = onChange()
    }
    private val observer = object : ContentObserver(handler) {
        override fun onChange(selfChange: Boolean) = this@VolumeHub.onChange()
    }

    fun start() {
        val filter = IntentFilter().apply {
            addAction("android.media.VOLUME_CHANGED_ACTION")
            addAction("android.media.STREAM_MUTE_CHANGED_ACTION")
            addAction(AudioManager.RINGER_MODE_CHANGED_ACTION)
        }
        if (Build.VERSION.SDK_INT >= 33) {
            context.registerReceiver(receiver, filter, null, handler, Context.RECEIVER_NOT_EXPORTED)
        } else {
            context.registerReceiver(receiver, filter, null, handler)
        }
        context.contentResolver.registerContentObserver(Settings.System.CONTENT_URI, true, observer)
    }

    fun stop() {
        try { context.unregisterReceiver(receiver) } catch (_: Exception) {}
        context.contentResolver.unregisterContentObserver(observer)
    }

    val dndGranted: Boolean get() = nm.isNotificationPolicyAccessGranted

    fun toJson(): JSONObject {
        val s = JSONObject()
        for ((name, stream) in streams) {
            s.put(name, JSONObject().apply {
                put("level", audio.getStreamVolume(stream))
                put("max", audio.getStreamMaxVolume(stream))
                put("min", if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(stream) else 0)
                put("muted", audio.isStreamMute(stream))
            })
        }
        return JSONObject().apply {
            put("streams", s)
            put("ringer", when (audio.ringerMode) {
                AudioManager.RINGER_MODE_SILENT -> "silent"
                AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
                else -> "normal"
            })
        }
    }

    fun set(name: String, level: Int?, step: Int?, mute: Boolean?) {
        val stream = streams[name] ?: return
        guard {
            when {
                mute != null -> audio.adjustStreamVolume(stream, if (mute) AudioManager.ADJUST_MUTE else AudioManager.ADJUST_UNMUTE, 0)
                step != null -> audio.adjustStreamVolume(stream, if (step > 0) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, 0)
                level != null -> {
                    val min = if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(stream) else 0
                    val v = level.coerceIn(min, audio.getStreamMaxVolume(stream))
                    if (audio.isStreamMute(stream) && v > 0) audio.adjustStreamVolume(stream, AudioManager.ADJUST_UNMUTE, 0)
                    audio.setStreamVolume(stream, v, 0)
                }
            }
        }
        handler.postDelayed({ onChange() }, 80)
    }

    fun ringer(mode: String) {
        guard {
            audio.ringerMode = when (mode) {
                "silent" -> AudioManager.RINGER_MODE_SILENT
                "vibrate" -> AudioManager.RINGER_MODE_VIBRATE
                else -> AudioManager.RINGER_MODE_NORMAL
            }
        }
        handler.postDelayed({ onChange() }, 80)
    }

    private inline fun guard(block: () -> Unit) {
        try {
            block()
        } catch (e: SecurityException) {
            // Muting ring/notification or entering silent mode needs Do Not Disturb access.
            onError("Allow Do Not Disturb access in Phone Deck Bridge to change this")
        } catch (e: Exception) {
            onError("Volume change failed: ${e.message}")
        }
    }
}
