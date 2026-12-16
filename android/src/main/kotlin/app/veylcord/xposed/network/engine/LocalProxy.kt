package app.veylcord.xposed.network.engine

import java.io.IOException
import java.io.InputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicReference

/**
 * An HTTP proxy for the app's own connections, inside its own process.
 *
 * Networking libraries with native sockets of their own are out of reach for hooks on Java's, but all of them can be told
 * to use a proxy. The app's TLS connections then come through here and leave through sockets that the engine can adjust.
 * Apart from how the ClientHello is sent, everything is passed on as it is, and nothing can be decrypted.
 *
 * It also makes up for strategies that don't get a single connection through: nothing is lost until the server answers,
 * so the proxy can start over with another strategy without the app noticing.
 */
internal class LocalProxy(
    private val engine: NetworkEngine,
    private val desync: Desync,
    private val workers: Workers,
    /** Whether the connection from a port on the device to the proxy comes from the app. Others have no business here. */
    private val isOwnConnection: (port: Int, proxyPort: Int) -> Boolean,
    private val answerTimeoutMs: Int = 3_000,
) : AutoCloseable {
    private var server: ServerSocket? = null
    private var acceptor: Thread? = null

    /** Where the proxy listens, on [HOST]. Null before [start]. */
    @get:Synchronized
    val port: Int? get() = server?.localPort

    /** Starts the proxy, unless it already runs. */
    @Synchronized
    @Throws(IOException::class)
    fun start() {
        if (server != null) return
        val server = ServerSocket(0, BACKLOG, InetAddress.getByName(HOST))
        try {
            // Better no proxy than one that turns the app away.
            if (!recognizesApp(server)) throw IOException("Can't tell the app's connections from others")
        } catch (e: IOException) {
            server.close()
            throw e
        }
        this.server = server
        acceptor = Thread({ accept(server) }, "veylcord-net-proxy").apply {
            isDaemon = true
            start()
        }
    }

    /** Connects to the proxy from here. The system doesn't allow that on the main thread, not even within the device. */
    private fun recognizesApp(server: ServerSocket): Boolean {
        val check = workers.submit {
            OwnSocket().use { own ->
                own.connect(InetSocketAddress(HOST, server.localPort), CHECK_TIMEOUT_MS)
                server.soTimeout = CHECK_TIMEOUT_MS
                server.accept().use { it.port == own.localPort && isOwnConnection(it.port, it.localPort) }
            }
        }
        return try {
            check.get(2L * CHECK_TIMEOUT_MS, TimeUnit.MILLISECONDS).also { server.soTimeout = 0 }
        } catch (e: ExecutionException) {
            throw IOException(e.cause)
        } catch (e: TimeoutException) {
            throw IOException(e)
        }
    }

    /** Stops accepting connections. Open ones end when either side closes them. */
    @Synchronized
    override fun close() {
        server?.close()
        server = null
        // The system keeps the port open until nobody waits for connections on it anymore.
        acceptor?.join(CHECK_TIMEOUT_MS.toLong())
        acceptor = null
    }

    private fun accept(server: ServerSocket) {
        while (true) {
            val client = try {
                server.accept()
            } catch (_: IOException) {
                if (server.isClosed) return
                // Out of file descriptors, most likely. That has to pass first.
                Thread.sleep(100)
                continue
            }
            try {
                workers.submit { client.use { if (isOwnConnection(it.port, it.localPort)) serve(it) } }
            } catch (_: RejectedExecutionException) {
                return client.close()
            } catch (_: OutOfMemoryError) {
                // That's also what the system throws when it has no threads left.
                client.close()
            }
        }
    }

    private fun serve(client: Socket) {
        client.tcpNoDelay = true
        client.soTimeout = REQUEST_TIMEOUT_MS
        val input = client.getInputStream().buffered()
        val (host, port) = readTarget(input) ?: return client.answer("400 Bad Request")

        engine.awaitReady()
        val server = try {
            connect(engine.resolve(host), port)
        } catch (_: IOException) {
            return client.answer("502 Bad Gateway")
        }
        client.answer("200 Connection established")

        val (connected, answer) = try {
            exchange(host, server, readStart(input))
        } catch (e: IOException) {
            server.close()
            throw e
        } ?: return client.reset()
        connected.use {
            client.getOutputStream().write(answer)
            relay(client, input, connected)
        }
    }

    /** Reads an HTTP CONNECT request. Returns null if it's anything else. */
    private fun readTarget(input: InputStream): Pair<String, Int>? {
        val request = input.readLine().split(' ')
        var lines = 0
        while (input.readLine().isNotEmpty()) if (++lines > MAX_HEADERS) return null

        if (request.size != 3 || request[0] != "CONNECT") return null
        val host = request[1].substringBeforeLast(':').removeSurrounding("[", "]")
        val port = request[1].substringAfterLast(':').toIntOrNull()?.takeIf { it in 1..0xffff } ?: return null
        return if (host.isEmpty()) null else host to port
    }

    private fun Socket.answer(status: String) = getOutputStream().write("HTTP/1.1 $status\r\n\r\n".toByteArray())

    /** Lets the app see a broken connection, rather than one that ended normally. */
    private fun Socket.reset() = setSoLinger(true, 0)

    /** Connects to whichever address answers first. Earlier ones get a head start. */
    private fun connect(addresses: List<InetAddress>, port: Int): Socket {
        val first = AtomicReference<Socket>()
        return workers.race(addresses.take(MAX_ADDRESSES), STAGGER_MS, Cancellation()) { address, attempt ->
            val socket = attempt.register(OwnSocket())
            try {
                socket.connect(InetSocketAddress(address, port), CONNECT_TIMEOUT_MS)
                socket.tcpNoDelay = true
            } catch (e: IOException) {
                attempt.release(socket)
                throw ConnectionException(Failure.UNREACHABLE, e)
            }
            if (!attempt.keep(socket) || !first.compareAndSet(null, socket)) {
                socket.close()
                throw ConnectionException(Failure.CANCELLED)
            }
            socket
        }
    }

    /** Reads what the app sends first. If that's a ClientHello, it's all of it. */
    private fun readStart(input: InputStream): ByteArray {
        val buffer = ByteArray(MAX_RECORD)
        var size = 0
        do {
            val count = input.read(buffer, size, buffer.size - size)
            if (count < 0) break
            size += count
            val expected = when {
                buffer[0] != CONTENT_TYPE_HANDSHAKE -> 0
                size < RECORD_HEADER -> RECORD_HEADER
                else -> RECORD_HEADER + ((buffer[3].toInt() and 0xff shl 8) or (buffer[4].toInt() and 0xff))
            }
        } while (size < expected.coerceAtMost(buffer.size))
        return buffer.copyOf(size)
    }

    /**
     * Sends the [start] and waits for the server's answer. If none comes, it tries again in other ways.
     * Returns the connection that worked and what it answered, or null if none did.
     */
    private fun exchange(host: String, connection: Socket, start: ByteArray): Pair<Socket, ByteArray>? {
        val hello = ClientHello.parse(start, 0, start.size)
        if (hello == null) {
            // Not TLS, so there's nothing to adjust, and no telling who has to speak next.
            connection.getOutputStream().write(start)
            return connection to ByteArray(0)
        }
        val strategies = engine.strategiesFor(host)
        var server = connection
        var failure: IOException? = null

        for ((index, strategy) in strategies.withIndex()) {
            val last = index == strategies.lastIndex
            try {
                if (index > 0) server = connect(listOf(connection.inetAddress), connection.port)
                val segments = strategy.segment(hello, start, 0, start.size)
                if (index == 0) engine.onClientHello(segments != null, proxied = true)

                val out = server.getOutputStream()
                if (segments == null) out.write(start) else desync.send(server, out, strategy, segments)

                server.soTimeout = if (last) 0 else answerTimeoutMs
                val buffer = ByteArray(BUFFER)
                val size = server.getInputStream().read(buffer)
                if (size < 0) throw IOException("Closed without an answer")
                // An alert or a block page. If there's nothing left to try, the app should see it.
                if (!last && buffer[0] != CONTENT_TYPE_HANDSHAKE) throw IOException("Refused")

                server.soTimeout = 0
                engine.onFirstAnswer(null)
                if (index > 0) engine.onFallback(host, strategy)
                return server to buffer.copyOf(size)
            } catch (e: IOException) {
                server.close()
                failure = e
            }
        }
        engine.onFirstAnswer(failure)
        return null
    }

    /** Passes everything on in both directions until one side is done. */
    private fun relay(client: Socket, input: InputStream, server: Socket) {
        client.soTimeout = 0
        val uploaded = CountDownLatch(1)
        val downloaded = CountDownLatch(1)
        workers.submit {
            try {
                pump(input, server)
                downloaded.await(LINGER_MS, TimeUnit.MILLISECONDS)
            } catch (_: IOException) {
                // The other direction notices too, as the connection is closed now.
            } finally {
                server.close()
                uploaded.countDown()
            }
        }
        try {
            pump(server.getInputStream(), client)
            downloaded.countDown()
            uploaded.await(LINGER_MS, TimeUnit.MILLISECONDS)
        } catch (_: IOException) {
            runCatching { client.reset() }
        } finally {
            downloaded.countDown()
        }
    }

    private fun pump(from: InputStream, to: Socket) {
        val out = to.getOutputStream()
        val buffer = ByteArray(BUFFER)
        while (true) {
            val size = from.read(buffer)
            if (size < 0) break
            out.write(buffer, 0, size)
        }
        to.shutdownOutput()
    }

    companion object {
        const val HOST = "127.0.0.1"

        private const val CONTENT_TYPE_HANDSHAKE: Byte = 0x16
        private const val BACKLOG = 64
        private const val MAX_HEADERS = 64
        private const val MAX_ADDRESSES = 4
        private const val RECORD_HEADER = 5
        private const val MAX_RECORD = RECORD_HEADER + (1 shl 14)
        private const val BUFFER = 16 * 1024
        private const val CHECK_TIMEOUT_MS = 1_000
        private const val STAGGER_MS = 300L
        private const val CONNECT_TIMEOUT_MS = 10_000
        private const val REQUEST_TIMEOUT_MS = 30_000

        /** How long one direction may go on after the other one ended. */
        private const val LINGER_MS = 10_000L
    }
}
