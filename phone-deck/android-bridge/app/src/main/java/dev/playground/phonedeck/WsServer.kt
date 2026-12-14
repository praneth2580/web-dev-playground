package dev.playground.phonedeck

import android.util.Base64
import android.util.Log
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.EOFException
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Minimal RFC 6455 WebSocket server (text frames, ping/pong, close, fragmentation).
 * Bound to the loopback interface only, so nothing outside the phone can reach it.
 */
class WsServer(
    private val port: Int,
    private val listener: Listener,
) {
    interface Listener {
        fun allowOrigin(origin: String?): Boolean
        fun onOpen(client: Client)
        fun onText(client: Client, text: String)
        fun onClose(client: Client)
    }

    private var server: ServerSocket? = null
    private val pool: ExecutorService = Executors.newCachedThreadPool()
    val clients = CopyOnWriteArraySet<Client>()

    @Volatile var running = false
        private set

    fun start() {
        val ss = ServerSocket()
        ss.reuseAddress = true
        ss.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), port))
        server = ss
        running = true
        pool.execute { acceptLoop(ss) }
        Log.i(TAG, "Listening on 127.0.0.1:$port")
    }

    fun stop() {
        running = false
        try { server?.close() } catch (_: Exception) {}
        server = null
        clients.forEach { it.close(1001, "Bridge stopping") }
        clients.clear()
        pool.shutdownNow()
    }

    private fun acceptLoop(ss: ServerSocket) {
        while (running) {
            val socket = try { ss.accept() } catch (e: SocketException) { break } catch (e: Exception) { continue }
            pool.execute { handle(socket) }
        }
    }

    private fun handle(socket: Socket) {
        if (clients.size >= MAX_CONNECTIONS) {
            try { writeHttp(socket.getOutputStream(), "503 Service Unavailable", "text/plain", "Too many connections\n") } catch (_: Exception) {}
            socket.close()
            return
        }
        socket.tcpNoDelay = true
        socket.keepAlive = true
        socket.soTimeout = 10_000 // handshake must arrive promptly
        val input = DataInputStream(BufferedInputStream(socket.getInputStream()))
        val output = socket.getOutputStream()

        val request = try { readHead(input) } catch (e: Exception) { null }
        if (request == null) { socket.close(); return }
        val lines = request.split("\r\n")
        val requestLine = lines.firstOrNull().orEmpty()
        val headers = lines.drop(1).mapNotNull { line ->
            val i = line.indexOf(':')
            if (i <= 0) null else line.substring(0, i).trim().lowercase() to line.substring(i + 1).trim()
        }.toMap()

        val isUpgrade = headers["upgrade"]?.equals("websocket", ignoreCase = true) == true
        val key = headers["sec-websocket-key"]
        if (!requestLine.startsWith("GET ") || !isUpgrade || key.isNullOrEmpty()) {
            val body = "Phone Deck Bridge is running. Connect over WebSocket.\n"
            writeHttp(output, "200 OK", "text/plain; charset=utf-8", body)
            socket.close()
            return
        }

        val origin = headers["origin"]?.trim()?.trimEnd('/')?.lowercase()?.takeIf { it.isNotEmpty() }
        if (!listener.allowOrigin(origin)) {
            Log.w(TAG, "Rejected origin $origin")
            writeHttp(output, "403 Forbidden", "text/plain", "Origin not allowed: $origin\n")
            socket.close()
            return
        }

        val accept = Base64.encodeToString(
            MessageDigest.getInstance("SHA-1").digest((key + GUID).toByteArray(Charsets.US_ASCII)),
            Base64.NO_WRAP,
        )
        output.write(
            ("HTTP/1.1 101 Switching Protocols\r\n" +
                "Upgrade: websocket\r\n" +
                "Connection: Upgrade\r\n" +
                "Sec-WebSocket-Accept: $accept\r\n\r\n").toByteArray(Charsets.US_ASCII),
        )
        output.flush()
        socket.soTimeout = 0

        val client = Client(socket, output, origin)
        clients.add(client)
        listener.onOpen(client)
        try {
            readFrames(client, input)
        } catch (_: EOFException) {
        } catch (_: SocketException) {
        } catch (e: Exception) {
            Log.w(TAG, "Client error", e)
        } finally {
            clients.remove(client)
            client.close(1000, "")
            listener.onClose(client)
        }
    }

    private fun readHead(input: DataInputStream): String? {
        val buf = ByteArrayOutputStream()
        var matched = 0
        val terminator = byteArrayOf(13, 10, 13, 10)
        while (buf.size() < 8192) {
            val b = input.read()
            if (b < 0) return null
            buf.write(b)
            matched = if (b.toByte() == terminator[matched]) matched + 1 else if (b == 13) 1 else 0
            if (matched == 4) return buf.toString(Charsets.ISO_8859_1.name())
        }
        return null
    }

    private fun writeHttp(out: OutputStream, status: String, type: String, body: String) {
        val bytes = body.toByteArray(Charsets.UTF_8)
        out.write(
            ("HTTP/1.1 $status\r\nContent-Type: $type\r\nContent-Length: ${bytes.size}\r\n" +
                "Connection: close\r\n\r\n").toByteArray(Charsets.US_ASCII),
        )
        out.write(bytes)
        out.flush()
    }

    private fun readFrames(client: Client, input: DataInputStream) {
        val message = ByteArrayOutputStream()
        var messageOpcode = -1
        while (true) {
            val b0 = input.readUnsignedByte()
            val b1 = input.readUnsignedByte()
            val fin = b0 and 0x80 != 0
            val opcode = b0 and 0x0F
            val masked = b1 and 0x80 != 0
            var len = (b1 and 0x7F).toLong()
            if (len == 126L) len = input.readUnsignedShort().toLong()
            else if (len == 127L) len = input.readLong()
            if (!masked) { client.close(1002, "Client frames must be masked"); return }
            if (len < 0 || len > MAX_MESSAGE || message.size() + len > MAX_MESSAGE) {
                client.close(1009, "Message too big"); return
            }
            val mask = ByteArray(4).also { input.readFully(it) }
            val payload = ByteArray(len.toInt()).also { input.readFully(it) }
            for (i in payload.indices) payload[i] = (payload[i].toInt() xor mask[i and 3].toInt()).toByte()

            when (opcode) {
                OP_CONT, OP_TEXT, OP_BINARY -> {
                    if (opcode != OP_CONT) { message.reset(); messageOpcode = opcode }
                    message.write(payload)
                    if (fin) {
                        if (messageOpcode == OP_TEXT) {
                            if (!client.consumeToken()) { client.close(1008, "Rate limit exceeded"); return }
                            listener.onText(client, message.toString(Charsets.UTF_8.name()))
                        }
                        message.reset()
                    }
                }
                OP_CLOSE -> { client.close(1000, ""); return }
                OP_PING -> client.sendFrame(OP_PONG, payload)
                OP_PONG -> {}
                else -> { client.close(1002, "Unknown opcode"); return }
            }
        }
    }

    inner class Client(
        private val socket: Socket,
        private val out: OutputStream,
        val origin: String?,
    ) {
        /** The approved app this socket authenticated as (null until then). */
        @Volatile var session: ApprovedClient? = null
        val authed: Boolean get() = session != null
        @Volatile var scopes: Set<Scope> = emptySet()
        /** Waiting for the user to approve a pairing request. */
        @Volatile var pairing = false
        @Volatile private var closed = false
        val isClosed: Boolean get() = closed

        // Token bucket: sustained 30 messages/s, bursts up to 60.
        private var bucket = 60.0
        private var bucketAt = System.nanoTime()
        fun consumeToken(): Boolean {
            val now = System.nanoTime()
            bucket = minOf(60.0, bucket + (now - bucketAt) / 1e9 * 30.0)
            bucketAt = now
            if (bucket < 1.0) return false
            bucket -= 1.0
            return true
        }

        fun has(scope: Scope) = scope in scopes
        // Writes happen off the main thread, in order, one queue per client.
        private val writer = Executors.newSingleThreadExecutor()

        fun send(text: String) {
            if (closed) return
            val bytes = text.toByteArray(Charsets.UTF_8)
            try { writer.execute { sendFrame(OP_TEXT, bytes) } } catch (_: Exception) {}
        }

        @Synchronized
        fun sendFrame(opcode: Int, payload: ByteArray) {
            if (closed && opcode != OP_CLOSE) return
            try {
                val header = ByteArrayOutputStream(10)
                header.write(0x80 or opcode)
                when {
                    payload.size < 126 -> header.write(payload.size)
                    payload.size < 65536 -> {
                        header.write(126)
                        header.write(payload.size ushr 8 and 0xFF)
                        header.write(payload.size and 0xFF)
                    }
                    else -> {
                        header.write(127)
                        val l = payload.size.toLong()
                        for (shift in 56 downTo 0 step 8) header.write((l ushr shift and 0xFF).toInt())
                    }
                }
                out.write(header.toByteArray())
                out.write(payload)
                out.flush()
            } catch (_: Exception) {
                closeSocket()
            }
        }

        fun close(code: Int, reason: String) {
            if (closed) return
            closed = true
            val r = reason.toByteArray(Charsets.UTF_8)
            val payload = ByteArray(2 + r.size)
            payload[0] = (code ushr 8).toByte()
            payload[1] = code.toByte()
            System.arraycopy(r, 0, payload, 2, r.size)
            try {
                writer.execute {
                    sendFrame(OP_CLOSE, payload)
                    closeSocket()
                }
                writer.shutdown()
                writer.awaitTermination(300, TimeUnit.MILLISECONDS)
            } catch (_: Exception) {
            }
            closeSocket()
        }

        private fun closeSocket() {
            try { socket.close() } catch (_: Exception) {}
        }
    }

    companion object {
        private const val TAG = "PhoneDeck/Ws"
        private const val GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
        private const val MAX_MESSAGE = 64 * 1024
        private const val MAX_CONNECTIONS = 8
        private const val OP_CONT = 0x0
        private const val OP_TEXT = 0x1
        private const val OP_BINARY = 0x2
        private const val OP_CLOSE = 0x8
        private const val OP_PING = 0x9
        private const val OP_PONG = 0xA
    }
}
