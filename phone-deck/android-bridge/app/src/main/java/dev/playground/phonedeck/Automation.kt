package dev.playground.phonedeck

import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import org.json.JSONObject

/**
 * Tasker / MacroDroid / Automate integration through the Locale ("Tasker plugin") API, which all
 * three support: the host opens [AutomationActivity] to configure an action and stores the
 * returned Bundle; when its macro or task runs, it sends that Bundle to [AutomationReceiver].
 *
 * Each Bundle is signed (see [ClientStore.signAutomation]) so other apps can't forge actions.
 */
object Automation {
    // Locale plugin API (shared by Tasker, MacroDroid, Automate, Locale…)
    const val ACTION_EDIT = "com.twofortyfouram.locale.intent.action.EDIT_SETTING"
    const val ACTION_FIRE = "com.twofortyfouram.locale.intent.action.FIRE_SETTING"
    const val EXTRA_BUNDLE = "com.twofortyfouram.locale.intent.extra.BUNDLE"
    const val EXTRA_BLURB = "com.twofortyfouram.locale.intent.extra.BLURB"

    const val ORIGIN_PREFIX = "automation:"

    private const val K_VERSION = "dev.playground.phonedeck.V"
    private const val K_HOST = "dev.playground.phonedeck.HOST"
    private const val K_ACTION = "dev.playground.phonedeck.ACTION"
    private const val K_STREAM = "dev.playground.phonedeck.STREAM"
    private const val K_PERCENT = "dev.playground.phonedeck.PERCENT"
    private const val K_SIG = "dev.playground.phonedeck.SIG"

    enum class Param { NONE, STREAM, STREAM_PERCENT }

    data class Action(val id: String, val title: String, val scope: Scope, val param: Param = Param.NONE)

    val ACTIONS = listOf(
        Action("media.toggle", "Play / pause", Scope.MEDIA),
        Action("media.play", "Play", Scope.MEDIA),
        Action("media.pause", "Pause", Scope.MEDIA),
        Action("media.next", "Next track", Scope.MEDIA),
        Action("media.prev", "Previous track", Scope.MEDIA),
        Action("media.forward", "Skip forward 10 s", Scope.MEDIA),
        Action("media.rewind", "Skip back 10 s", Scope.MEDIA),
        Action("media.stop", "Stop", Scope.MEDIA),

        Action("volume.up", "Volume up", Scope.VOLUME, Param.STREAM),
        Action("volume.down", "Volume down", Scope.VOLUME, Param.STREAM),
        Action("volume.set", "Set volume to…", Scope.VOLUME, Param.STREAM_PERCENT),
        Action("volume.mute", "Mute", Scope.VOLUME, Param.STREAM),
        Action("volume.unmute", "Unmute", Scope.VOLUME, Param.STREAM),
        Action("ringer.normal", "Ringer: sound", Scope.VOLUME),
        Action("ringer.vibrate", "Ringer: vibrate", Scope.VOLUME),
        Action("ringer.silent", "Ringer: silent", Scope.VOLUME),

        Action("call.answer", "Answer call", Scope.CALLS),
        Action("call.decline", "Decline call", Scope.CALLS),
        Action("call.end", "End call", Scope.CALLS),
        Action("call.silence", "Silence ringing", Scope.CALLS),
        Action("call.mute", "Toggle microphone mute", Scope.CALLS),
        Action("call.speaker", "Toggle speakerphone", Scope.CALLS),
    )

    val STREAMS = linkedMapOf(
        "music" to "Media",
        "call" to "Call",
        "ring" to "Ring",
        "notification" to "Notifications",
        "alarm" to "Alarm",
    )

    fun action(id: String) = ACTIONS.firstOrNull { it.id == id }

    data class Config(val hostId: String, val action: String, val stream: String? = null, val percent: Int? = null) {
        /** The exact text that is signed: any change to the Bundle invalidates the signature. */
        fun payload() = "v1|$hostId|$action|${stream ?: ""}|${percent ?: ""}"
    }

    fun toBundle(c: Config, sig: String) = Bundle().apply {
        putInt(K_VERSION, 1)
        putString(K_HOST, c.hostId)
        putString(K_ACTION, c.action)
        c.stream?.let { putString(K_STREAM, it) }
        c.percent?.let { putInt(K_PERCENT, it) }
        putString(K_SIG, sig)
    }

    /** Parses a Bundle; null if it isn't one of ours or is malformed. */
    fun fromBundle(b: Bundle?): Pair<Config, String>? {
        if (b == null || b.getInt(K_VERSION, 0) != 1) return null
        val host = b.getString(K_HOST) ?: return null
        val act = action(b.getString(K_ACTION) ?: return null) ?: return null
        val stream = b.getString(K_STREAM)?.takeIf { it in STREAMS }
        val percent = if (b.containsKey(K_PERCENT)) b.getInt(K_PERCENT).coerceIn(0, 100) else null
        if (act.param != Param.NONE && stream == null) return null
        if (act.param == Param.STREAM_PERCENT && percent == null) return null
        val sig = b.getString(K_SIG) ?: return null
        return Config(host, act.id, stream, percent) to sig
    }

    /** Short description the host shows under the action, e.g. "Set volume to… Media 40%". */
    fun blurb(c: Config): String {
        val a = action(c.action) ?: return c.action
        return when (a.param) {
            Param.NONE -> a.title
            Param.STREAM -> "${a.title} · ${STREAMS[c.stream]}"
            Param.STREAM_PERCENT -> "Set ${STREAMS[c.stream]} volume to ${c.percent}%"
        }
    }

    /** Translates an action into the same message the WebSocket protocol uses. */
    fun toCommand(context: Context, c: Config): JSONObject {
        val (group, verb) = c.action.split('.', limit = 2).let { it[0] to it[1] }
        return when (group) {
            "media" -> JSONObject().put("type", "media").put("action", verb)
            "volume" -> JSONObject().put("type", "volume").put("stream", c.stream).apply {
                when (verb) {
                    "up" -> put("step", 1)
                    "down" -> put("step", -1)
                    "mute" -> put("mute", true)
                    "unmute" -> put("mute", false)
                    "set" -> put("level", percentToLevel(context, c.stream!!, c.percent ?: 0))
                }
            }
            "ringer" -> JSONObject().put("type", "ringer").put("mode", verb)
            else -> JSONObject().put("type", "call").put("action", verb) // mute / speaker toggle when "on" is absent
        }
    }

    private fun percentToLevel(context: Context, stream: String, percent: Int): Int {
        val audio = context.getSystemService(AudioManager::class.java)
        val s = when (stream) {
            "call" -> AudioManager.STREAM_VOICE_CALL
            "ring" -> AudioManager.STREAM_RING
            "notification" -> AudioManager.STREAM_NOTIFICATION
            "alarm" -> AudioManager.STREAM_ALARM
            else -> AudioManager.STREAM_MUSIC
        }
        val min = if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(s) else 0
        val max = audio.getStreamMaxVolume(s)
        return (min + Math.round((max - min) * percent / 100f)).coerceIn(min, max)
    }
}
