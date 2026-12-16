package app.veylcord.xposed.network.engine

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.UnknownHostException
import java.nio.file.Files
import java.security.KeyStore
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManagerFactory
import kotlin.concurrent.thread
import okio.ByteString.Companion.encodeUtf8

internal const val API_HOST = "discord.test"
internal const val GATEWAY_HOST = "gateway.test"
internal const val CDN_HOST = "cdn.test"

private const val LOCALHOST = "127.0.0.1"
private const val BLOCK_PAGE = "127.0.0.2"

/** What the equipment between the app and the servers does. */
internal enum class Filtering {
    NONE,

    /** Puts the TCP stream back together, and resets connections if the first TLS record names a blocked host. */
    RESET_BY_RECORD,

    /** Same, but leaves the connection hanging instead. */
    DROP_BY_RECORD,

    /** Also puts TLS records back together, which no strategy can get around. */
    RESET_BY_HANDSHAKE,
}

/**
 * Stands in for Discord, a DNS-over-HTTPS server, and a network with [filtering] in front of both, all on localhost.
 * Real sockets and real TLS connect everything.
 */
internal class FakeNetwork : AutoCloseable {
    @Volatile
    var filtering = Filtering.NONE

    /** Makes the system's lookups lead to a block page, which can't have a valid certificate. */
    @Volatile
    var poisonedDns = false

    @Volatile
    var state = NetworkState("home", "Wi-Fi", online = true, validated = true)

    val blockedConnections = AtomicInteger()
    val secureLookups = AtomicInteger()
    val statuses = CopyOnWriteArrayList<EngineStatus>()

    private val sockets = CopyOnWriteArrayList<AutoCloseable>()
    private val server = serverContext("server").serverSocketFactory.createServerSocket(0, 50, InetAddress.getByName(LOCALHOST))
    private val filter = ServerSocket(0, 50, InetAddress.getByName(LOCALHOST))
    private val blockPage = serverContext("block-page").serverSocketFactory
        .createServerSocket(filter.localPort, 50, InetAddress.getByName(BLOCK_PAGE))

    val clientSockets: SSLSocketFactory = clientContext.socketFactory
    val port get() = filter.localPort

    val environment = object : NetworkEnvironment {
        override fun currentNetwork() = state
        override fun systemLookup(host: String) = when {
            !state.online -> throw UnknownHostException(host)
            host == LOCALHOST -> listOf(InetAddress.getByName(host))
            host !in HOSTS -> throw UnknownHostException(host)
            else -> listOf(InetAddress.getByName(if (poisonedDns) BLOCK_PAGE else LOCALHOST))
        }
    }

    init {
        accept(server, ::serve)
        accept(filter, ::filter)
        accept(blockPage) { it.getInputStream().read() }
    }

    private fun accept(server: ServerSocket, handle: (Socket) -> Unit) {
        sockets += server
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: continue
                sockets += socket
                thread(isDaemon = true) {
                    runCatching { handle(socket) }
                    runCatching { socket.close() }
                }
            }
        }
    }

    // region Filter

    private fun filter(client: Socket) {
        val input = client.getInputStream()
        val seen = ByteArrayOutputStream()

        fun record(): ByteArray {
            val header = input.readExactly(5)
            seen.write(header)
            val size = (header[3].toInt() and 0xff shl 8) or (header[4].toInt() and 0xff)
            return input.readExactly(size).also { seen.write(it) }
        }

        if (filtering != Filtering.NONE) {
            var handshake = record()
            if (filtering == Filtering.RESET_BY_HANDSHAKE) {
                fun size() = handshake.drop(1).take(3).fold(0) { size, byte -> (size shl 8) or (byte.toInt() and 0xff) }
                while (handshake.size < 4 || handshake.size < 4 + size()) handshake += record()
            }
            val text = handshake.toString(Charsets.ISO_8859_1)
            if (HOSTS.any { it in text }) {
                blockedConnections.incrementAndGet()
                if (filtering == Filtering.DROP_BY_RECORD) Thread.sleep(60_000)
                client.setSoLinger(true, 0)
                return
            }
        }

        Socket(LOCALHOST, server.localPort).use { upstream ->
            sockets += upstream
            val back = thread(isDaemon = true) {
                runCatching { upstream.getInputStream().copyTo(client.getOutputStream()) }
                runCatching { client.close() }
            }
            upstream.getOutputStream().write(seen.toByteArray())
            runCatching { input.copyTo(upstream.getOutputStream()) }
            runCatching { upstream.shutdownOutput() }
            back.join(1000)
        }
    }

    // endregion

    // region Servers

    private fun serve(socket: Socket) {
        val input = socket.getInputStream().buffered()
        val output = socket.getOutputStream()

        fun respond(status: String, body: ByteArray = ByteArray(0), vararg headers: String) {
            val head = listOf("HTTP/1.1 $status", "Content-Length: ${body.size}", *headers)
            output.write(head.joinToString("\r\n", postfix = "\r\n\r\n").toByteArray() + body)
            output.flush()
        }

        while (true) {
            val lines = generateSequence { input.line() }.takeWhile { it.isNotEmpty() }.toList()
            val headers = lines.drop(1).associate { it.substringBefore(": ").lowercase() to it.substringAfter(": ") }
            val (method, path) = lines.firstOrNull()?.split(' ') ?: return
            when {
                path == "/dns-query" -> {
                    val query = input.readExactly(headers.getValue("content-length").toInt())
                    secureLookups.incrementAndGet()
                    respond("200 OK", dnsAnswer(query))
                }

                method == "HEAD" -> respond("403 Forbidden")

                headers["upgrade"] == "websocket" -> {
                    val key = headers.getValue("sec-websocket-key") + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
                    output.write(
                        ("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
                            "Sec-WebSocket-Accept: ${key.encodeUtf8().sha1().base64()}\r\n\r\n").toByteArray()
                    )
                    val hello = """{"t":null,"s":null,"op":10,"d":{"heartbeat_interval":41250}}""".toByteArray()
                    output.write(byteArrayOf(0x81.toByte(), hello.size.toByte()) + hello)
                    output.flush()
                    input.read()
                    return
                }

                else -> respond("200 OK", """{"url":"wss://$GATEWAY_HOST:$port"}""".toByteArray())
            }
        }
    }

    /** Answers with the address of the filter for our hosts, or with no such name. */
    private fun dnsAnswer(query: ByteArray): ByteArray {
        val name = buildString {
            var at = 12
            while (query[at] > 0) {
                append(query, at + 1, query[at].toInt()).append('.')
                at += 1 + query[at]
            }
        }.dropLast(1)
        val known = name in HOSTS && query[query.size - 3].toInt() == DnsMessage.TYPE_A
        val answer = query.copyOf()
        answer[2] = 0x81.toByte()
        answer[3] = if (known) 0x80.toByte() else 0x83.toByte()
        if (!known) return answer
        answer[7] = 1
        val record = byteArrayOf(0xc0.toByte(), 12, 0, 1, 0, 1, 0, 0, 1, 0x2c, 0, 4, 127, 0, 0, 1)
        return answer + record
    }

    // endregion

    override fun close() = sockets.forEach { runCatching { it.close() } }

    companion object {
        private val HOSTS = setOf(API_HOST, GATEWAY_HOST, CDN_HOST)
        private const val PASSWORD = "password"

        private val directory: File = Files.createTempDirectory("veylcord-tls").toFile().apply { deleteOnExit() }

        /** Only the "server" key is trusted. The block page has one for the same names, but nobody vouches for it. */
        private val keys = mutableMapOf<String, KeyStore>()

        private fun keyStore(name: String): KeyStore = synchronized(keys) {
            keys.getOrPut(name) {
                val file = File(directory, "$name.p12").apply { deleteOnExit() }
                val names = HOSTS.joinToString(",") { "dns:$it" } + ",ip:$LOCALHOST"
                val process = ProcessBuilder(
                    File(System.getProperty("java.home"), "bin/keytool").path,
                    "-genkeypair", "-alias", name, "-keyalg", "EC", "-dname", "CN=$name", "-ext", "san=$names",
                    "-storetype", "PKCS12", "-keystore", file.path, "-storepass", PASSWORD,
                ).redirectErrorStream(true).start()
                val output = process.inputStream.reader().readText()
                check(process.waitFor() == 0) { output }
                KeyStore.getInstance("PKCS12").apply { file.inputStream().use { load(it, PASSWORD.toCharArray()) } }
            }
        }

        private fun serverContext(name: String): SSLContext {
            val keys = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm())
            keys.init(keyStore(name), PASSWORD.toCharArray())
            return SSLContext.getInstance("TLS").apply { init(keys.keyManagers, null, null) }
        }

        private val clientContext by lazy {
            val trusted = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
                load(null)
                setCertificateEntry("server", keyStore("server").getCertificate("server"))
            }
            val trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()).apply { init(trusted) }
            SSLContext.getInstance("TLS").apply { init(null, trust.trustManagers, null) }
        }
    }
}

private fun InputStream.line(): String? {
    val line = ByteArrayOutputStream()
    while (true) {
        when (val b = read()) {
            -1 -> return null
            '\n'.code -> return line.toString().removeSuffix("\r")
            else -> line.write(b)
        }
    }
}

private fun StringBuilder.append(bytes: ByteArray, off: Int, len: Int) = append(String(bytes, off, len, Charsets.US_ASCII))
