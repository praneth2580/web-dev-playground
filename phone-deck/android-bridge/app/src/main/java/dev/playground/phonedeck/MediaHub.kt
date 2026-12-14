package dev.playground.phonedeck

import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Handler
import android.os.SystemClock
import android.util.Base64
import android.view.KeyEvent
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * Tracks every active media session on the phone (any app: music, video, podcasts…) and
 * forwards transport commands to the one being controlled.
 */
class MediaHub(
    private val context: Context,
    private val listenerComponent: ComponentName,
    private val handler: Handler,
    private val onChange: () -> Unit,
    private val onArt: (key: String, dataUrl: String) -> Unit,
) {
    private val msm = context.getSystemService(MediaSessionManager::class.java)
    private val audio = context.getSystemService(AudioManager::class.java)
    private var controllers: List<MediaController> = emptyList()
    private val callbacks = HashMap<MediaSession.Token, MediaController.Callback>()
    private var selectedId: String? = null

    private val iconCache = HashMap<String, String?>()
    private val labelCache = HashMap<String, String>()
    private var lastArtKey: String? = null
    private var lastArtData: String? = null

    private val sessionsListener = MediaSessionManager.OnActiveSessionsChangedListener { list ->
        attach(list ?: emptyList())
    }

    fun start() {
        msm.addOnActiveSessionsChangedListener(sessionsListener, listenerComponent, handler)
        attach(msm.getActiveSessions(listenerComponent))
    }

    fun stop() {
        try { msm.removeOnActiveSessionsChangedListener(sessionsListener) } catch (_: Exception) {}
        controllers.forEach { c -> callbacks[c.sessionToken]?.let { c.unregisterCallback(it) } }
        callbacks.clear()
        controllers = emptyList()
    }

    /** Sessions worth showing: has a title, or is actually playing (skips idle husks like the search widget). */
    private fun visible(): List<MediaController> = controllers.filter { c ->
        isPlaying(c) || !c.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).isNullOrBlank()
    }

    private fun attach(list: List<MediaController>) {
        val keep = list.map { it.sessionToken }.toSet()
        controllers.filter { it.sessionToken !in keep }.forEach { c ->
            callbacks.remove(c.sessionToken)?.let { c.unregisterCallback(it) }
        }
        for (c in list) {
            if (callbacks.containsKey(c.sessionToken)) continue
            val cb = object : MediaController.Callback() {
                override fun onPlaybackStateChanged(state: PlaybackState?) = onChange()
                override fun onMetadataChanged(metadata: MediaMetadata?) = onChange()
                override fun onSessionDestroyed() = onChange()
            }
            c.registerCallback(cb, handler)
            callbacks[c.sessionToken] = cb
        }
        controllers = list
        onChange()
    }

    private fun idOf(c: MediaController) = "${c.packageName}#${Integer.toHexString(c.sessionToken.hashCode())}"

    private fun isPlaying(c: MediaController) = c.playbackState?.state.let {
        it == PlaybackState.STATE_PLAYING || it == PlaybackState.STATE_BUFFERING || it == PlaybackState.STATE_FAST_FORWARDING || it == PlaybackState.STATE_REWINDING
    }

    /**
     * Which session to control: the user's pick sticks while it exists, unless it is idle and
     * another app is actively playing. Otherwise the first playing session, otherwise the most recent.
     */
    fun current(): MediaController? {
        val list = visible()
        val picked = list.firstOrNull { idOf(it) == selectedId }
        val playing = list.firstOrNull { isPlaying(it) }
        return when {
            picked != null && (isPlaying(picked) || playing == null) -> picked
            playing != null -> playing
            else -> list.firstOrNull()
        }
    }

    fun select(id: String) {
        if (visible().any { idOf(it) == id }) {
            selectedId = id
            onChange()
        }
    }

    fun command(action: String, position: Long?, id: String?) {
        val c = (id?.let { target -> controllers.firstOrNull { idOf(it) == target } }) ?: current()
        if (c == null) {
            // No session is registered — a media key still wakes the most recent player.
            val code = when (action) {
                "play", "toggle" -> KeyEvent.KEYCODE_MEDIA_PLAY
                "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
                "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
                "prev" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
                else -> return
            }
            audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
            audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
            return
        }
        val t = c.transportControls
        val pos = positionOf(c)
        val canSeek = can(c, PlaybackState.ACTION_SEEK_TO)
        when (action) {
            "toggle" -> if (isPlaying(c)) t.pause() else t.play()
            "play" -> t.play()
            "pause" -> t.pause()
            "stop" -> t.stop()
            "next" -> t.skipToNext()
            "prev" -> t.skipToPrevious()
            "seek" -> if (position != null) t.seekTo(position.coerceAtLeast(0))
            "rewind" -> if (canSeek) t.seekTo((pos - SKIP_MS).coerceAtLeast(0)) else t.rewind()
            "forward" -> {
                val dur = c.metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0
                if (canSeek) t.seekTo(if (dur > 0) (pos + SKIP_MS).coerceAtMost(dur - 1000) else pos + SKIP_MS) else t.fastForward()
            }
        }
    }

    private fun can(c: MediaController, flag: Long): Boolean {
        val actions = c.playbackState?.actions ?: 0L
        return actions == 0L || actions and flag != 0L // many apps leave actions unset — assume yes
    }

    private fun positionOf(c: MediaController): Long {
        val s = c.playbackState ?: return 0
        var pos = s.position
        if (s.state == PlaybackState.STATE_PLAYING && s.lastPositionUpdateTime > 0) {
            pos += ((SystemClock.elapsedRealtime() - s.lastPositionUpdateTime) * s.playbackSpeed).toLong()
        }
        val dur = c.metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0
        return if (dur > 0) pos.coerceIn(0, dur) else pos.coerceAtLeast(0)
    }

    fun toJson(): JSONObject {
        val sessions = JSONArray()
        for (c in visible()) {
            sessions.put(JSONObject().apply {
                put("id", idOf(c))
                put("pkg", c.packageName)
                put("app", label(c.packageName))
                icon(c.packageName)?.let { put("icon", it) }
                put("playing", isPlaying(c))
                put("title", c.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "")
            })
        }
        val cur = current()
        val curJson = cur?.let { c ->
            val m = c.metadata
            val s = c.playbackState
            val title = m?.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: m?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE) ?: ""
            val artist = m?.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: m?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                ?: m?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE) ?: ""
            val album = m?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: ""
            val duration = (m?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L).coerceAtLeast(0)
            val artKey = artFor(c, title, artist, album)
            JSONObject().apply {
                put("id", idOf(c))
                put("pkg", c.packageName)
                put("app", label(c.packageName))
                icon(c.packageName)?.let { put("icon", it) }
                put("title", title)
                put("artist", artist)
                put("album", album)
                put("duration", duration)
                put("position", positionOf(c))
                put("positionAt", System.currentTimeMillis())
                put("speed", (s?.playbackSpeed ?: 1f).toDouble().takeIf { it > 0 } ?: 1.0)
                put("playing", isPlaying(c))
                put("state", stateName(s?.state))
                if (artKey != null) put("artKey", artKey)
                put("actions", JSONObject().apply {
                    put("play", can(c, PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PLAY_PAUSE))
                    put("pause", can(c, PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE))
                    put("next", can(c, PlaybackState.ACTION_SKIP_TO_NEXT))
                    put("prev", can(c, PlaybackState.ACTION_SKIP_TO_PREVIOUS))
                    put("seek", can(c, PlaybackState.ACTION_SEEK_TO) && duration > 0)
                    put("rewind", can(c, PlaybackState.ACTION_REWIND) || can(c, PlaybackState.ACTION_SEEK_TO))
                    put("forward", can(c, PlaybackState.ACTION_FAST_FORWARD) || can(c, PlaybackState.ACTION_SEEK_TO))
                })
            }
        }
        return JSONObject().apply {
            put("sessions", sessions)
            put("current", curJson ?: JSONObject.NULL)
        }
    }

    /** Last encoded artwork, for sending to a newly connected client. */
    fun lastArt(): Pair<String, String>? {
        val k = lastArtKey ?: return null
        val d = lastArtData ?: return null
        return k to d
    }

    private fun artFor(c: MediaController, title: String, artist: String, album: String): String? {
        val m = c.metadata ?: return null
        val bmp = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
            ?: m.getBitmap(MediaMetadata.METADATA_KEY_ART)
            ?: m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
        val uri = if (bmp == null) {
            m.getString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI)
                ?: m.getString(MediaMetadata.METADATA_KEY_ART_URI)
                ?: m.getString(MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI)
        } else null
        if (bmp == null && uri == null) return null
        val key = "${c.packageName}|$title|$artist|$album|" + (bmp?.let { "${it.width}x${it.height}:${it.generationId}" } ?: uri)
        val hashed = Integer.toHexString(key.hashCode())
        if (hashed == lastArtKey) return hashed
        val bitmap = bmp ?: uri?.let { loadUri(it) } ?: return null
        val data = encodeJpeg(bitmap, 512) ?: return null
        lastArtKey = hashed
        lastArtData = data
        onArt(hashed, data)
        return hashed
    }

    private fun loadUri(s: String): Bitmap? = try {
        val uri = Uri.parse(s)
        if (uri.scheme == "content" || uri.scheme == "android.resource" || uri.scheme == "file") {
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
        } else null // never fetch remote URLs from the bridge
    } catch (_: Exception) { null }

    private fun label(pkg: String): String = labelCache.getOrPut(pkg) {
        try {
            val pm = context.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) { pkg }
    }

    private fun icon(pkg: String): String? = iconCache.getOrPut(pkg) {
        try {
            val d = context.packageManager.getApplicationIcon(pkg)
            encodePng(drawableToBitmap(d, 72))
        } catch (_: Exception) { null }
    }

    private fun drawableToBitmap(d: Drawable, size: Int): Bitmap {
        if (d is BitmapDrawable && d.bitmap != null) return Bitmap.createScaledBitmap(d.bitmap, size, size, true)
        val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(b)
        d.setBounds(0, 0, size, size)
        d.draw(canvas)
        return b
    }

    private fun encodeJpeg(src: Bitmap, max: Int): String? = try {
        val scale = minOf(1f, max.toFloat() / maxOf(src.width, src.height))
        val b = if (scale < 1f) Bitmap.createScaledBitmap(src, (src.width * scale).toInt().coerceAtLeast(1), (src.height * scale).toInt().coerceAtLeast(1), true) else src
        val out = ByteArrayOutputStream()
        b.compress(Bitmap.CompressFormat.JPEG, 82, out)
        "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (_: Exception) { null }

    private fun encodePng(b: Bitmap): String {
        val out = ByteArrayOutputStream()
        b.compress(Bitmap.CompressFormat.PNG, 100, out)
        return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    private fun stateName(s: Int?) = when (s) {
        PlaybackState.STATE_PLAYING -> "playing"
        PlaybackState.STATE_PAUSED -> "paused"
        PlaybackState.STATE_BUFFERING, PlaybackState.STATE_CONNECTING -> "buffering"
        PlaybackState.STATE_STOPPED -> "stopped"
        PlaybackState.STATE_ERROR -> "error"
        PlaybackState.STATE_FAST_FORWARDING, PlaybackState.STATE_REWINDING -> "seeking"
        else -> "none"
    }

    companion object {
        private const val SKIP_MS = 10_000L
    }
}
