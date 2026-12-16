package app.veylcord.launcher

import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection
import kotlin.concurrent.thread

/** Opens a connection to an address. Tests have their own, for a server on the same computer. */
internal fun interface Opener {
    fun open(url: String): HttpURLConnection

    /** Whether nobody waits for the answers anymore. */
    val isCanceled: Boolean get() = false
}

/** Only takes HTTPS, with certificates that Android accepts. */
internal val https = Opener { url ->
    URL(url).openConnection() as? HttpsURLConnection
        ?: throw ProblemException(Problem.UPDATE_INVALID, "The address isn't HTTPS")
}

/**
 * Opens the connections of an installation, one at a time, and ends them when the user cancels it.
 *
 * Interrupting the thread isn't enough for that. It would go on waiting for a server that doesn't answer, and
 * Android's connections can forget the interrupt, so that it looks like a broken connection that is worth another try.
 */
internal class Connections(private val opener: Opener = https) : Opener {
    @Volatile private var latest: HttpURLConnection? = null

    @Volatile
    override var isCanceled = false
        private set

    override fun open(url: String): HttpURLConnection {
        val connection = opener.open(url)
        latest = connection
        if (isCanceled) throw InterruptedException()
        return connection
    }

    fun cancel() {
        isCanceled = true
        val connection = latest ?: return
        // Android doesn't want this on the main thread.
        thread(name = "disconnect") { runCatching { connection.disconnect() } }
    }

    /** Opens connections again, for the next installation. */
    fun reset() {
        latest = null
        isCanceled = false
    }
}

/** Runs [read] on the connection to [url]. Headers have to be set in [prepare]. */
internal fun <T> Opener.use(
    url: String,
    prepare: (HttpURLConnection) -> Unit = {},
    read: (HttpURLConnection) -> T,
): T {
    if (isCanceled) throw InterruptedException()
    val connection = open(url)
    try {
        connection.connectTimeout = TIMEOUT
        connection.readTimeout = TIMEOUT
        // Android's own value has the model of the phone.
        connection.setRequestProperty("User-Agent", "Veylcord-Launcher")
        connection.setRequestProperty("Accept-Encoding", "identity")
        prepare(connection)
        return read(connection)
    } catch (e: IOException) {
        // A cancellation isn't a problem of the connection, even if it looks like one.
        if (isCanceled) throw InterruptedException()
        interruptible()
        throw e
    } finally {
        connection.disconnect()
    }
}

/** Gets a file from a release. */
internal fun <T : Any> Opener.get(url: String, read: (InputStream) -> T): T =
    getIfThere(url, read) ?: throw ProblemException(Problem.UPDATE_UNREACHABLE, "HTTP 404")

/** Same, but returns null if the server doesn't have it. */
internal fun <T : Any> Opener.getIfThere(url: String, read: (InputStream) -> T): T? = try {
    use(url) { connection ->
        when (val status = connection.responseCode) {
            HttpURLConnection.HTTP_OK -> connection.inputStream.use(read)
            HttpURLConnection.HTTP_NOT_FOUND -> null
            else -> throw ProblemException(Problem.UPDATE_UNREACHABLE, "HTTP $status")
        }
    }
} catch (e: IOException) {
    throw ProblemException(Problem.UPDATE_UNREACHABLE, e.toString(), e)
}

/**
 * Takes out of [text] what doesn't belong on the screen or in a log.
 * Servers pass on to addresses that are only for this phone, and those can be in the messages of errors.
 */
internal fun withoutSecrets(text: String): String = ADDRESS.replace(text) { match ->
    val (scheme, host, path) = match.destructured
    if (host in OPEN_HOSTS) "$scheme$host${path.substringBefore('?').substringBefore('#')}" else "$scheme$host"
}

private val ADDRESS = Regex("(https?://)([^/\\s?#]+)([^\\s]*)")

/** The servers whose addresses are the same for everyone. */
private val OPEN_HOSTS = Discord.MIRRORS.map(::hostOf) + listOf("github.com", "api.github.com")

/** Lets a cancellation in between two steps that can't be interrupted themselves. */
internal fun interruptible() {
    if (Thread.interrupted()) throw InterruptedException()
}

/** Reads everything, or returns null if there are more than [limit] bytes. */
internal fun InputStream.readAtMost(limit: Int): ByteArray? {
    val buffer = ByteArray(limit + 1)
    var size = 0
    while (size < buffer.size) {
        val read = read(buffer, size, buffer.size - size)
        if (read < 0) return buffer.copyOf(size)
        size += read
    }
    return null
}

/** Copies [size] bytes, and returns their SHA-256 digest. Fails if there are more or fewer. */
internal fun InputStream.copyExactly(
    size: Long,
    write: (ByteArray, Int, Int) -> Unit,
    onProgress: (Long) -> Unit,
): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val copied = copyTo({ buffer, offset, length ->
        write(buffer, offset, length)
        digest.update(buffer, offset, length)
    }) {
        if (it > size) throw ProblemException(Problem.UPDATE_INVALID, "The file is larger than $size bytes")
        onProgress(it)
    }
    if (copied != size) throw ProblemException(Problem.UPDATE_INVALID, "The file has $copied bytes, not $size")
    return digest.digest().toHex()
}

/** Copies everything to [write], and returns how much it was. Stops if the thread is interrupted. */
internal fun InputStream.copyTo(write: (ByteArray, Int, Int) -> Unit, onProgress: (Long) -> Unit): Long {
    val buffer = ByteArray(BUFFER)
    var copied = 0L
    while (true) {
        interruptible()
        val read = read(buffer)
        if (read < 0) return copied
        write(buffer, 0, read)
        copied += read
        onProgress(copied)
    }
}

private const val TIMEOUT = 20_000
private const val BUFFER = 64 * 1024
