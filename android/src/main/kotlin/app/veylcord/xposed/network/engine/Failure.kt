package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.security.cert.CertificateException
import javax.net.ssl.SSLPeerUnverifiedException

/** Why a connection attempt failed. */
internal enum class Failure(
    /** Whether filtering equipment on the path causes this. */
    val looksBlocked: Boolean,
    val message: String,
) {
    LOOKUP(true, "The address couldn't be looked up"),
    UNREACHABLE(true, "The server couldn't be reached"),
    RESET(true, "The connection was closed while it was being secured"),
    TIMEOUT(true, "The server didn't answer while the connection was being secured"),
    CERTIFICATE(true, "Something else answered in the server's place, with an invalid certificate"),
    PROTOCOL(false, "The server sent an unexpected answer"),
    NOT_APPLIED(false, "This device's TLS stack doesn't let the engine adjust connections"),
    CANCELLED(false, "Cancelled"),
}

internal class ConnectionException(val failure: Failure, cause: Throwable? = null, message: String = failure.message) :
    IOException(message, cause) {
    /** Safe to log: exception messages can have addresses in them, so only their types are used. */
    val summary: String
        get() = generateSequence(cause) { it.cause }.take(3).map { it.javaClass.simpleName }.distinct().toList()
            .let { if (it.isEmpty()) message!! else "$message (${it.joinToString(" < ")})" }
}

/** Classifies an error thrown while a TLS connection was being set up. */
internal fun handshakeFailure(error: Throwable): Failure {
    val causes = generateSequence(error) { it.cause }.take(8).toList()
    return when {
        causes.any { it is CertificateException || it is SSLPeerUnverifiedException } -> Failure.CERTIFICATE
        causes.any { it is UnknownHostException } -> Failure.LOOKUP
        causes.any { it is SocketTimeoutException } -> Failure.TIMEOUT
        else -> Failure.RESET
    }
}

/** Lets another thread abort blocking network calls by closing what they're blocked on. Can be part of a bigger one. */
internal class Cancellation : AutoCloseable {
    private val open = mutableSetOf<AutoCloseable>()

    @Volatile
    var isCancelled = false
        private set

    fun <T : AutoCloseable> register(resource: T): T {
        synchronized(open) {
            if (!isCancelled) {
                open += resource
                return resource
            }
        }
        runCatching { resource.close() }
        throw ConnectionException(Failure.CANCELLED)
    }

    /** Lets a resource outlive this. Returns false if it's too late, and the resource is closed. */
    fun keep(resource: AutoCloseable): Boolean = synchronized(open) { open.remove(resource) }

    fun release(resource: AutoCloseable) {
        synchronized(open) { open -= resource }
        runCatching { resource.close() }
    }

    fun check() {
        if (isCancelled) throw ConnectionException(Failure.CANCELLED)
    }

    fun cancel() {
        val resources = synchronized(open) {
            isCancelled = true
            open.toList().also { open.clear() }
        }
        resources.forEach { runCatching { it.close() } }
    }

    override fun close() = cancel()
}
