package app.veylcord.launcher

import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

/** Opens a connection to an address. Tests have their own, for a server on the same computer. */
internal typealias Opener = (String) -> HttpURLConnection

/** Only takes HTTPS, with certificates that Android accepts. */
internal fun openHttps(url: String): HttpURLConnection =
    URL(url).openConnection() as? HttpsURLConnection
        ?: throw ProblemException(Problem.UPDATE_INVALID, "The address isn't HTTPS")

/** Runs [read] on the connection to [url]. Headers have to be set in [prepare]. */
internal fun <T> Opener.use(
    url: String,
    prepare: (HttpURLConnection) -> Unit = {},
    read: (HttpURLConnection) -> T,
): T {
    val connection = this(url)
    try {
        connection.connectTimeout = TIMEOUT
        connection.readTimeout = TIMEOUT
        // Android's own value has the model of the phone.
        connection.setRequestProperty("User-Agent", "Veylcord-Launcher")
        connection.setRequestProperty("Accept-Encoding", "identity")
        prepare(connection)
        return read(connection)
    } finally {
        connection.disconnect()
    }
}

/** Gets a file from a release. */
internal fun <T> Opener.get(url: String, read: (InputStream) -> T): T = try {
    use(url) { connection ->
        val status = connection.responseCode
        if (status != HttpURLConnection.HTTP_OK) throw ProblemException(Problem.UPDATE_UNREACHABLE, "HTTP $status")
        connection.inputStream.use(read)
    }
} catch (e: IOException) {
    throw ProblemException(Problem.UPDATE_UNREACHABLE, e.toString(), e)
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
        if (Thread.interrupted()) throw InterruptedException()
        val read = read(buffer)
        if (read < 0) return copied
        write(buffer, 0, read)
        copied += read
        onProgress(copied)
    }
}

private const val TIMEOUT = 20_000
private const val BUFFER = 64 * 1024
