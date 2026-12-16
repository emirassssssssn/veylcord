package app.veylcord.xposed.network.engine

import java.io.BufferedInputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.SSLPeerUnverifiedException
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/** A socket for the engine's checks, with its own [Strategy] whatever the one in use for the app is. */
internal class EngineSocket(private val strategy: Strategy, private val desync: Desync) : OwnSocket() {
    /** Whether the strategy really changed how the ClientHello was sent. */
    @Volatile
    var desynced = false
        private set

    override fun getOutputStream(): OutputStream =
        DesyncOutputStream(super.getOutputStream(), this, desync, { strategy }) { desynced = it }
}

internal class TlsConnection(
    private val socket: SSLSocket,
    private val raw: EngineSocket,
    private var cancellation: Cancellation,
) : AutoCloseable {
    val input: InputStream = BufferedInputStream(socket.inputStream)
    val output: OutputStream = socket.outputStream

    /** Puts the connection under the control of someone else. Returns false if it's too late, and the connection closed. */
    fun handOver(to: Cancellation): Boolean {
        val own = cancellation
        val alive = own.keep(raw) && own.keep(socket)
        cancellation = to
        try {
            to.register(raw)
            to.register(socket)
        } catch (_: ConnectionException) {
            return false
        }
        return alive
    }

    override fun close() {
        // In this order, as the TLS stack may otherwise wait for the server to say goodbye.
        cancellation.release(raw)
        cancellation.release(socket)
    }
}

/**
 * Opens TLS connections for the engine's own checks and lookups.
 *
 * They go through the platform's default TLS stack, with its trust store and hostname verification, so an answer from
 * anyone but the real server fails.
 */
internal class TlsConnector(
    private val desync: Desync,
    private val socketFactory: () -> SSLSocketFactory = { SSLSocketFactory.getDefault() as SSLSocketFactory },
    /** Verified on top of the TLS stack's own check. */
    private val hostnameVerifier: HostnameVerifier? = null,
    private val connectTimeoutMs: Int = 4_000,
    private val readTimeoutMs: Int = 4_000,
) {
    /** @throws ConnectionException */
    fun open(
        host: String,
        addresses: List<InetAddress>,
        port: Int,
        strategy: Strategy,
        cancellation: Cancellation,
    ): TlsConnection {
        var failure: ConnectionException? = null
        for (address in addresses.take(MAX_ADDRESSES)) {
            val socket = cancellation.register(EngineSocket(strategy, desync))
            try {
                socket.connect(InetSocketAddress(address, port), connectTimeoutMs)
            } catch (e: IOException) {
                cancellation.release(socket)
                cancellation.check()
                failure = ConnectionException(Failure.UNREACHABLE, e)
                continue
            }
            return secure(host, port, socket, strategy, cancellation)
        }
        throw failure ?: ConnectionException(Failure.LOOKUP)
    }

    private fun secure(
        host: String,
        port: Int,
        raw: EngineSocket,
        strategy: Strategy,
        cancellation: Cancellation,
    ): TlsConnection {
        try {
            raw.soTimeout = readTimeoutMs
            val socket = cancellation.register(socketFactory().createSocket(raw, host, port, true) as SSLSocket)
            try {
                socket.sslParameters = socket.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
                socket.startHandshake()
                if (hostnameVerifier?.verify(host, socket.session) == false) throw SSLPeerUnverifiedException(host)
                if (strategy != Strategy.DIRECT && !raw.desynced) throw ConnectionException(Failure.NOT_APPLIED)
                return TlsConnection(socket, raw, cancellation)
            } catch (e: Throwable) {
                cancellation.release(raw)
                cancellation.release(socket)
                throw e
            }
        } catch (e: Exception) {
            cancellation.release(raw)
            cancellation.check()
            // Some TLS stacks write to the file descriptor instead of the socket's stream. The strategy had no effect
            // then, so neither a success nor a failure says anything about it.
            if (strategy != Strategy.DIRECT && !raw.desynced) throw ConnectionException(Failure.NOT_APPLIED, e)
            throw e as? ConnectionException ?: ConnectionException(handshakeFailure(e), e)
        }
    }

    private companion object {
        const val MAX_ADDRESSES = 2
    }
}
