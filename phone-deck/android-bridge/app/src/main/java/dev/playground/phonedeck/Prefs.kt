package dev.playground.phonedeck

import android.content.Context
import android.content.SharedPreferences

/** Bridge-wide settings (per-client credentials live in [ClientStore]). */
class Prefs(context: Context) {
    private val sp: SharedPreferences =
        context.getSharedPreferences("phone_deck_bridge", Context.MODE_PRIVATE)

    var port: Int
        get() = sp.getInt(KEY_PORT, DEFAULT_PORT)
        set(value) = sp.edit().putInt(KEY_PORT, value).apply()

    /** The Phone Deck PWA opened by the "Open Phone Deck" button. */
    var pwaUrl: String
        get() = sp.getString(KEY_URL, DEFAULT_URL) ?: DEFAULT_URL
        set(value) = sp.edit().putString(KEY_URL, value).apply()

    /** Kill-switch: when off, only already-approved apps can connect. */
    var allowPairing: Boolean
        get() = sp.getBoolean(KEY_ALLOW_PAIRING, true)
        set(value) = sp.edit().putBoolean(KEY_ALLOW_PAIRING, value).apply()

    /** Show an ongoing notification while any app is connected. */
    var connectedNotice: Boolean
        get() = sp.getBoolean(KEY_NOTICE, true)
        set(value) = sp.edit().putBoolean(KEY_NOTICE, value).apply()

    companion object {
        const val DEFAULT_PORT = 8765
        const val DEFAULT_URL = "https://praneth2580.github.io/web-dev-playground/phone-deck/"
        private const val KEY_PORT = "port"
        private const val KEY_URL = "pwa_url"
        private const val KEY_ALLOW_PAIRING = "allow_pairing"
        private const val KEY_NOTICE = "connected_notice"

        /** Origin (scheme://host[:port]) of a URL, lower-cased, or null if it has none. */
        fun originOf(url: String): String? = try {
            val u = android.net.Uri.parse(url.trim())
            val scheme = u.scheme?.lowercase() ?: return null
            val host = u.host?.lowercase() ?: return null
            val defaultPort = (scheme == "https" && u.port == 443) || (scheme == "http" && u.port == 80)
            if (u.port == -1 || defaultPort) "$scheme://$host" else "$scheme://$host:${u.port}"
        } catch (_: Exception) { null }
    }
}
