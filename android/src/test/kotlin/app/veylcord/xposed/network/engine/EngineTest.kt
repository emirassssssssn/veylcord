package app.veylcord.xposed.network.engine

import java.net.InetSocketAddress
import java.net.Proxy
import java.net.Socket
import java.nio.file.Files
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.*
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource
import okio.FileSystem
import okio.Path.Companion.toOkioPath

/** Sets up whole engines, and connects through them like the app does. */
internal abstract class EngineTest {
    protected val network = FakeNetwork()
    protected val directory = Files.createTempDirectory("veylcord-network").toFile()
    protected val engines = mutableListOf<NetworkEngine>()
    protected val closeables = mutableListOf<AutoCloseable>()
    protected val logs = CopyOnWriteArrayList<String>()
    protected val desync = Desync(SocketTuning.None) { _, _ -> error("Can't be used here") }

    @AfterTest
    fun cleanup() {
        closeables.forEach { it.close() }
        engines.forEach { it.stop() }
        network.close()
        directory.deleteRecursively()
    }

    protected fun store() = NetworkStore(
        FileSystem.SYSTEM,
        directory.toOkioPath() / "network.json",
        directory.toOkioPath() / "profiles.json",
        directory.toOkioPath() / "addresses.json",
        network.endpoints,
        onError = { throw it },
    )

    /** A new engine in the same installation. [consent] is what the user said in the past. */
    protected fun engine(
        consent: Consent? = null,
        secureDns: Boolean = true,
        timeoutMs: Int = 1_500,
        now: () -> Long = System::currentTimeMillis,
    ): NetworkEngine {
        val store = store()
        if (consent != null) store.updateSettings { NetworkSettings(consent, secureDns) }
        val workers = Workers()
        val distances = Distances(SocketTuning.None, workers)
        val desync = Desync(SocketTuning.None, distances)
        val connector = TlsConnector(
            desync, { network.clientSockets }, connectTimeoutMs = timeoutMs, readTimeoutMs = timeoutMs,
        )
        return NetworkEngine(
            environment = network.environment,
            store = store,
            prober = Prober(connector, workers, network.endpoints),
            secureDns = SecureDns(
                connector, workers, listOf(DnsServer("Fake", DNS_SERVER, network.port)), addressBook = store,
            ),
            distances = distances,
            workers = workers,
            strategies = Strategy.entries.filter(desync::supports),
            log = EngineLog { _, message -> logs += message },
            now = now,
            onStatus = { network.statuses += it },
        ).also {
            engines += it
            it.setForeground(true)
        }
    }

    protected fun NetworkEngine.await(status: EngineStatus) {
        val start = TimeSource.Monotonic.markNow()
        while (report().status != status) {
            if (start.elapsedNow() > 20.seconds) fail("Still ${report().status}: ${report().reason}\n$logs")
            Thread.sleep(5)
        }
    }

    protected fun NetworkEngine.proxy(isOwnConnection: (Int, Int) -> Boolean = { _, _ -> true }): LocalProxy {
        val workers = Workers().also { closeables += it }
        return LocalProxy(this, Dialer(this, desync, workers), workers, isOwnConnection).also {
            closeables.add(0, it)
            it.start()
        }
    }

    /** Connects like an app that was told to use a proxy. */
    protected fun LocalProxy.request(host: String = API_HOST, path: String = "/"): Int {
        val address = InetSocketAddress(LocalProxy.HOST, assertNotNull(port))
        val raw = Socket(Proxy(Proxy.Type.HTTP, address)).apply {
            soTimeout = 15_000
            connect(InetSocketAddress.createUnresolved(host, network.port))
        }
        network.clientSockets.createSocket(raw, host, network.port, true).use {
            it.getOutputStream().write("GET $path HTTP/1.1\r\n\r\n".toByteArray())
            return it.getInputStream().read()
        }
    }

    /** Connects like the app does, going through the same steps as the hooks. */
    protected fun NetworkEngine.connectLikeApp(): Int {
        awaitReady()
        val answer = runCatching { network.environment.systemLookup(API_HOST) }.getOrNull()
        val addresses = lookup(API_HOST) ?: correctLookup(API_HOST, answer) ?: answer!!
        val engine = this
        val raw = object : Socket() {
            override fun getOutputStream() = DesyncOutputStream(
                super.getOutputStream(), this, desync, { engine.plan.strategy }, { engine.onClientHello(it) },
            )

            override fun getInputStream() = FirstReadInputStream(super.getInputStream(), engine::onFirstAnswer)
        }
        raw.connect(InetSocketAddress(addresses.first(), network.port))
        network.clientSockets.createSocket(raw, API_HOST, network.port, true).use {
            it.getOutputStream().write("GET / HTTP/1.1\r\n\r\n".toByteArray())
            return it.getInputStream().read()
        }
    }
}
