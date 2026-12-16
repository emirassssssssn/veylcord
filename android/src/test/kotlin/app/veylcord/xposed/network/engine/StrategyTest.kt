package app.veylcord.xposed.network.engine

import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.Socket
import java.nio.ByteBuffer
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngineResult
import kotlin.test.*

private const val HOST = "gateway.discord.gg"

/** Real ClientHellos, from the JVM's TLS stack. */
private fun clientHello(host: String? = HOST): ByteArray {
    val context = SSLContext.getInstance("TLS").apply { init(null, null, null) }
    val engine = if (host == null) context.createSSLEngine() else context.createSSLEngine(host, 443)
    engine.useClientMode = true
    val out = ByteBuffer.allocate(engine.session.packetBufferSize)
    assertEquals(SSLEngineResult.Status.OK, engine.wrap(ByteBuffer.allocate(0), out).status)
    return out.array().copyOf(out.position())
}

private fun ByteArray.records(): List<ByteArray> = buildList {
    var at = 0
    while (at < size) {
        assertEquals(0x16, this@records[at].toInt())
        val size = (this@records[at + 3].toInt() and 0xff shl 8) or (this@records[at + 4].toInt() and 0xff)
        add(copyOfRange(at + 5, at + 5 + size))
        at += 5 + size
    }
}

private fun List<ByteArray>.join() = fold(ByteArray(0)) { all, part -> all + part }
private fun ByteArray.names(host: String) = host in toString(Charsets.ISO_8859_1)

private fun ByteArray.cut(strategy: Strategy) =
    strategy.segment(assertNotNull(ClientHello.parse(this, 0, size)), this, 0, size)

class StrategyTest {
    @Test
    fun `finds the server name`() {
        val bytes = clientHello()
        val hello = assertNotNull(ClientHello.parse(bytes, 0, bytes.size))
        assertEquals(bytes.size, hello.recordEnd)
        assertEquals(HOST, String(bytes.sliceArray(assertNotNull(hello.serverName)), Charsets.US_ASCII))
    }

    @Test
    fun `respects the offset into the buffer`() {
        val bytes = clientHello()
        val hello = assertNotNull(ClientHello.parse(ByteArray(7) + bytes, 7, bytes.size))
        assertEquals(HOST, String(bytes.sliceArray(assertNotNull(hello.serverName)), Charsets.US_ASCII))
    }

    @Test
    fun `accepts a ClientHello without a server name`() {
        val bytes = clientHello(host = null)
        assertNull(assertNotNull(ClientHello.parse(bytes, 0, bytes.size)).serverName)
    }

    @Test
    fun `ignores everything else`() {
        for (bytes in listOf(
            ByteArray(0),
            "GET / HTTP/1.1\r\nHost: $HOST\r\n\r\n".toByteArray(),
            byteArrayOf(0x17, 3, 3, 0, 5, 1, 2, 3, 4, 5),
            byteArrayOf(0x16, 3, 3, 0, 5, 2, 2, 3, 4, 5),
        )) assertNull(ClientHello.parse(bytes, 0, bytes.size))
    }

    @Test
    fun `survives every truncation and corruption`() {
        val bytes = clientHello()
        for (size in bytes.indices) {
            val hello = ClientHello.parse(bytes, 0, size) ?: continue
            for (strategy in Strategy.entries) {
                val sent = strategy.segment(hello, bytes, 0, size) ?: continue
                assertContentEquals(bytes.copyOf(size), sent.join(), "$strategy at $size")
            }
        }
        for (at in bytes.indices) {
            val broken = bytes.copyOf().also { it[at] = 0xff.toByte() }
            val hello = ClientHello.parse(broken, 0, broken.size) ?: continue
            for (strategy in Strategy.entries) strategy.segment(hello, broken, 0, broken.size)
        }
    }

    @Test
    fun `the server gets the same handshake whatever the strategy`() {
        for (bytes in listOf(clientHello(), clientHello(host = null))) {
            for (strategy in Strategy.entries - Strategy.DIRECT) {
                val segments = assertNotNull(bytes.cut(strategy), strategy.id)
                assertTrue(segments.none { it.isEmpty() }, strategy.id)
                assertContentEquals(bytes.records().join(), segments.join().records().join(), strategy.id)
            }
        }
    }

    @Test
    fun `keeps bytes after the ClientHello`() {
        val extra = byteArrayOf(0x14, 3, 3, 0, 1, 1)
        val bytes = clientHello() + extra
        for (strategy in Strategy.entries - Strategy.DIRECT) {
            val sent = assertNotNull(bytes.cut(strategy)).join()
            assertContentEquals(extra, sent.copyOfRange(sent.size - extra.size, sent.size), strategy.id)
        }
    }

    @Test
    fun `no record or segment has the whole server name`() {
        val bytes = clientHello()
        assertTrue(bytes.names(HOST))
        for (strategy in Strategy.entries - Strategy.DIRECT) {
            val segments = assertNotNull(bytes.cut(strategy))
            // Decoys hide it instead of cutting it.
            if (strategy.segmentCuts.isNotEmpty() && strategy.trick != Trick.DECOY) {
                assertTrue(segments.none { it.names(HOST) }, "${strategy.id} segments")
            }
            if (strategy.recordCuts.isNotEmpty()) {
                assertTrue(segments.join().records().none { it.names(HOST) }, "${strategy.id} records")
            }
        }
    }

    @Test
    fun `does nothing when direct`() = assertNull(clientHello().cut(Strategy.DIRECT))
}

class DecoyTest {
    @Test
    fun `is a complete ClientHello of any size, for another server`() {
        assertNull(Decoy.clientHello(100))
        for (size in 200..2_000) {
            val bytes = assertNotNull(Decoy.clientHello(size), "$size")
            assertEquals(size, bytes.size)
            val hello = assertNotNull(ClientHello.parse(bytes, 0, size))
            assertEquals(size, hello.recordEnd)
            assertEquals("www.w3.org", String(bytes.sliceArray(assertNotNull(hello.serverName)), Charsets.US_ASCII))
            // The handshake message fills the record, and the extensions fill the message.
            assertEquals(size - 9, bytes[7].toInt().and(0xff).shl(8) or bytes[8].toInt().and(0xff))
            var at = 9 + 2 + 32
            at += 1 + bytes[at]
            at += 2 + bytes[at + 1]
            at += 1 + bytes[at]
            at += 2
            while (at < size) at += 4 + (bytes[at + 2].toInt().and(0xff).shl(8) or bytes[at + 3].toInt().and(0xff))
            assertEquals(size, at)
        }
    }

    @Test
    fun `works in a real TLS stack`() {
        // A server that gets one answers it like any other ClientHello. This one has no certificate to go on with.
        val engine = SSLContext.getInstance("TLS").apply { init(null, null, null) }.createSSLEngine()
        engine.useClientMode = false
        val bytes = ByteBuffer.wrap(assertNotNull(Decoy.clientHello(517)))
        assertEquals(SSLEngineResult.Status.OK, engine.unwrap(bytes, ByteBuffer.allocate(20_000)).status)
        engine.delegatedTask.run()
        val failure = assertFails { engine.wrap(ByteBuffer.allocate(0), ByteBuffer.allocate(20_000)) }
        assertTrue("No available authentication scheme" in "$failure", "$failure")
    }
}

class DesyncOutputStreamTest {
    private val events = mutableListOf<String>()
    private val sent = mutableListOf<ByteArray>()
    private val hellos = mutableListOf<Boolean>()

    private val socket = object : Socket() {
        private var noDelay = false
        override fun getTcpNoDelay() = noDelay
        override fun setTcpNoDelay(on: Boolean) {
            noDelay = on
            events += "noDelay $on"
        }

        override fun sendUrgentData(data: Int) {
            events += "urgent"
        }

        override fun getInetAddress(): InetAddress = InetAddress.getLoopbackAddress()
    }

    private val tuning = object : SocketTuning {
        override val canLimitHops = true
        override val canSendDecoys = true
        override fun limitHops(socket: Socket, hops: Int?, address: InetAddress) {
            events += "hops $hops"
        }

        override fun sendDecoy(socket: Socket, decoy: ByteArray, real: ByteArray, hops: Int) {
            events += "decoy for $hops hops"
            assertEquals(real.size, decoy.size)
            sent += real
        }
    }

    private fun stream(strategy: Strategy, tuning: SocketTuning = this.tuning) =
        DesyncOutputStream(object : ByteArrayOutputStream() {
            override fun write(b: ByteArray, off: Int, len: Int) {
                events += "send"
                sent += b.copyOfRange(off, off + len)
            }
        }, socket, Desync(tuning) { _, _ -> 9 }, { strategy }) { hellos += it }

    @Test
    fun `only the first bytes are cut`() {
        val bytes = clientHello()
        val stream = stream(Strategy.SPLIT)
        stream.write(bytes)
        assertEquals(3, sent.size)
        stream.write(bytes)
        assertEquals(4, sent.size)
        assertContentEquals(bytes, sent.last())
        assertEquals(listOf(true), hellos)
    }

    @Test
    fun `other protocols pass through`() {
        val stream = stream(Strategy.RECORD_SPLIT)
        val request = "GET / HTTP/1.1\r\n\r\n".toByteArray()
        stream.write(request)
        stream.write(clientHello())
        assertEquals(2, sent.size)
        assertContentEquals(request, sent.first())
        assertEquals(listOf("send", "send"), events)
        assertTrue(hellos.isEmpty())
    }

    @Test
    fun `only the last segment but one expires, and the socket is left as it was`() {
        stream(Strategy.DISORDER).write(clientHello())
        assertEquals(listOf("noDelay true", "hops 1", "send", "hops null", "send", "noDelay false"), events)
        events.clear()
        stream(Strategy.SPLIT_DISORDER).write(clientHello())
        assertEquals(listOf("noDelay true", "send", "hops 1", "send", "hops null", "send", "noDelay false"), events)
    }

    @Test
    fun `a decoy takes the place of everything but the last byte`() {
        val bytes = clientHello()
        stream(Strategy.FAKE).write(bytes)
        assertEquals(listOf("noDelay true", "decoy for 8 hops", "send", "noDelay false"), events)
        assertEquals(listOf(bytes.size - 1, 1), sent.map { it.size })
        assertContentEquals(bytes, sent.join())
        events.clear()
        stream(Strategy.RECORD_FAKE).write(bytes)
        assertEquals(listOf("noDelay true", "decoy for 7 hops", "send", "noDelay false"), events)
    }

    @Test
    fun `falls back to plain segments where hops can't be limited`() {
        stream(Strategy.DISORDER, SocketTuning.None).write(clientHello())
        assertEquals(listOf("noDelay true", "send", "send", "noDelay false"), events)
    }

    @Test
    fun `urgent data goes between the first two segments`() {
        stream(Strategy.RECORD_URGENT).write(clientHello())
        assertEquals(listOf("noDelay true", "send", "urgent", "send", "noDelay false"), events)
    }

    @Test
    fun `reports a ClientHello it didn't cut`() {
        stream(Strategy.DIRECT).write(clientHello())
        assertEquals(listOf(false), hellos)
        assertEquals(listOf("send"), events)
    }
}
