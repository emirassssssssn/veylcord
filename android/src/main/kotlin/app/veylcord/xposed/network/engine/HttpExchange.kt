package app.veylcord.xposed.network.engine

import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.InputStream

/** The little of HTTP/1.1 that the engine's checks and lookups need, on a connection with a known [Strategy]. */
internal class HttpResponse(val status: Int, val headers: Map<String, String>, val body: ByteArray)

private const val MAX_LINE = 8 * 1024
private const val MAX_BODY = 64 * 1024

/** Sends one request and reads the answer. Leaves the connection open unless the server closes it. */
internal fun TlsConnection.exchange(
    method: String,
    host: String,
    path: String,
    headers: Map<String, String> = emptyMap(),
    body: ByteArray? = null,
): HttpResponse {
    val head = buildString {
        append("$method $path HTTP/1.1\r\nHost: $host\r\n")
        for ((name, value) in headers) append("$name: $value\r\n")
        if (body != null) append("Content-Length: ${body.size}\r\n")
        append("\r\n")
    }
    output.write(head.toByteArray(Charsets.ISO_8859_1) + (body ?: ByteArray(0)))
    output.flush()
    return readResponse(method)
}

private fun TlsConnection.readResponse(method: String): HttpResponse {
    val status = input.readLine().split(' ', limit = 3).let {
        if (it.size < 2 || !it[0].startsWith("HTTP/1.")) throw ConnectionException(Failure.PROTOCOL)
        it[1].toIntOrNull() ?: throw ConnectionException(Failure.PROTOCOL)
    }

    val headers = buildMap {
        while (true) {
            val line = input.readLine()
            if (line.isEmpty()) break
            if (size > 100) throw ConnectionException(Failure.PROTOCOL)
            put(line.substringBefore(':').trim().lowercase(), line.substringAfter(':', "").trim())
        }
    }

    val bodiless = method == "HEAD" || status in 100..199 || status == 204 || status == 304
    val length = headers["content-length"]?.toIntOrNull()
    val body = when {
        bodiless -> ByteArray(0)
        headers["transfer-encoding"].equals("chunked", ignoreCase = true) -> input.readChunked()
        length != null -> input.readExactly(length)
        else -> input.readUntilClosed()
    }
    return HttpResponse(status, headers, body)
}

internal fun InputStream.readLine(): String {
    val line = ByteArrayOutputStream()
    while (true) {
        when (val b = read()) {
            -1 -> throw EOFException()
            '\n'.code -> return line.toString("ISO-8859-1").removeSuffix("\r")
            else -> line.write(b)
        }
        if (line.size() > MAX_LINE) throw ConnectionException(Failure.PROTOCOL)
    }
}

internal fun InputStream.readExactly(size: Int): ByteArray {
    if (size !in 0..MAX_BODY) throw ConnectionException(Failure.PROTOCOL)
    val bytes = ByteArray(size)
    var at = 0
    while (at < size) {
        val count = read(bytes, at, size - at)
        if (count < 0) throw EOFException()
        at += count
    }
    return bytes
}

private fun InputStream.readChunked(): ByteArray {
    val body = ByteArrayOutputStream()
    while (true) {
        val size = readLine().substringBefore(';').trim().toIntOrNull(16) ?: throw ConnectionException(Failure.PROTOCOL)
        if (size < 0 || body.size() + size > MAX_BODY) throw ConnectionException(Failure.PROTOCOL)
        if (size == 0) {
            // Trailers.
            while (readLine().isNotEmpty()) continue
            return body.toByteArray()
        }
        body.write(readExactly(size))
        readLine()
    }
}

private fun InputStream.readUntilClosed(): ByteArray {
    val body = ByteArrayOutputStream()
    val buffer = ByteArray(4096)
    while (body.size() < MAX_BODY) {
        val count = read(buffer, 0, minOf(buffer.size, MAX_BODY - body.size()))
        if (count < 0) break
        body.write(buffer, 0, count)
    }
    return body.toByteArray()
}
