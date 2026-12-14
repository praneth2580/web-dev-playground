package dev.playground.phonedeck

import java.security.SecureRandom

/**
 * Abuse protection in front of authentication and pairing:
 *  • failed-auth throttling per origin and globally
 *  • pairing-request rate limits, and a cooldown for an origin after the user denies it
 *  • a single pending pairing request at a time, expiring after [PAIR_TIMEOUT_MS]
 * All methods are called on the main thread.
 */
class SecurityGate {
    private val rnd = SecureRandom()
    private val failures = HashMap<String, MutableList<Long>>()
    private val pairAttempts = HashMap<String, MutableList<Long>>()
    private val blockedUntil = HashMap<String, Long>()

    data class PairRequest(
        val id: String,
        val code: String,
        val name: String,
        val origin: String?,
        val scopes: Set<Scope>,
        val client: WsServer.Client,
        val expires: Long,
    )

    var pending: PairRequest? = null
        private set

    private fun key(origin: String?) = origin ?: "local"

    private fun recent(map: HashMap<String, MutableList<Long>>, k: String, window: Long): MutableList<Long> {
        val now = System.currentTimeMillis()
        return map.getOrPut(k) { mutableListOf() }.also { l -> l.removeAll { now - it > window } }
    }

    /** Null if allowed, otherwise the reason. */
    fun checkAuthAllowed(origin: String?): String? {
        val now = System.currentTimeMillis()
        if ((blockedUntil[GLOBAL] ?: 0) > now || (blockedUntil["auth:" + key(origin)] ?: 0) > now) return "rate-limited"
        return null
    }

    fun recordAuthFailure(origin: String?) {
        val now = System.currentTimeMillis()
        val mine = recent(failures, key(origin), FAIL_WINDOW_MS).apply { add(now) }
        val all = recent(failures, GLOBAL, FAIL_WINDOW_MS).apply { add(now) }
        if (mine.size >= FAILS_PER_ORIGIN) blockedUntil["auth:" + key(origin)] = now + BLOCK_MS
        if (all.size >= FAILS_GLOBAL) blockedUntil[GLOBAL] = now + BLOCK_MS
    }

    /** Null if a pairing request may be shown, otherwise the reason. */
    fun checkPairAllowed(origin: String?): String? {
        val now = System.currentTimeMillis()
        expirePending()
        if (pending != null) return "busy"
        if ((blockedUntil["deny:" + key(origin)] ?: 0) > now) return "cooldown"
        if (recent(pairAttempts, key(origin), PAIR_WINDOW_MS).size >= PAIRS_PER_WINDOW) return "rate-limited"
        return null
    }

    fun openRequest(name: String, origin: String?, scopes: Set<Scope>, client: WsServer.Client): PairRequest {
        recent(pairAttempts, key(origin), PAIR_WINDOW_MS).add(System.currentTimeMillis())
        val code = "%06d".format(rnd.nextInt(1_000_000))
        val id = java.lang.Long.toHexString(rnd.nextLong())
        return PairRequest(id, code, name, origin, scopes, client, System.currentTimeMillis() + PAIR_TIMEOUT_MS)
            .also { pending = it }
    }

    /** Removes the pending request if [id] matches. */
    fun take(id: String): PairRequest? = pending?.takeIf { it.id == id }?.also { pending = null }

    fun denied(origin: String?) {
        blockedUntil["deny:" + key(origin)] = System.currentTimeMillis() + DENY_COOLDOWN_MS
    }

    /** Returns the request if it just expired. */
    fun expirePending(): PairRequest? {
        val p = pending ?: return null
        if (p.expires > System.currentTimeMillis()) return null
        pending = null
        return p
    }

    companion object {
        private const val GLOBAL = "*"
        const val PAIR_TIMEOUT_MS = 60_000L
        private const val FAIL_WINDOW_MS = 5 * 60_000L
        private const val FAILS_PER_ORIGIN = 5
        private const val FAILS_GLOBAL = 20
        private const val BLOCK_MS = 5 * 60_000L
        private const val PAIR_WINDOW_MS = 10 * 60_000L
        private const val PAIRS_PER_WINDOW = 3
        private const val DENY_COOLDOWN_MS = 10 * 60_000L
    }
}
