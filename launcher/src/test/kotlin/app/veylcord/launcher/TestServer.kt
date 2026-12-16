package app.veylcord.launcher

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.URL

/** A server on this computer, which can also behave badly. */
internal class TestServer : AutoCloseable {
    data class Request(val path: String, val range: String?)

    class Page(val bytes: ByteArray, val supportsRange: Boolean = true, val status: Int = 200)

    val pages = mutableMapOf<String, Page>()
    val requests = mutableListOf<Request>()

    /** The paths of requests that only ask for the size. They aren't in [requests], and never break. */
    val probes = mutableListOf<String>()

    /** Whether the answers say how large a file is. */
    var tellsSize = true

    /** How many bytes the next answers send before the connection breaks. */
    val breakAfter = ArrayDeque<Int>()

    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
        createContext("/", ::answer)
        start()
    }
    val address = "http://127.0.0.1:${server.address.port}"
    val open = Opener { URL(it).openConnection() as HttpURLConnection }

    private fun answer(exchange: HttpExchange) {
        val range = exchange.requestHeaders.getFirst("Range")
        val isProbe = range == "bytes=0-0"
        if (isProbe) probes += exchange.requestURI.path else requests += Request(exchange.requestURI.path, range)
        val page = pages[exchange.requestURI.path]
        val start = range?.takeIf { page?.supportsRange == true && tellsSize }
            ?.removePrefix("bytes=")?.substringBefore('-')?.toInt()
        val size = page?.bytes?.size ?: 0
        when {
            page == null -> exchange.sendResponseHeaders(404, -1)
            page.status != 200 -> exchange.sendResponseHeaders(page.status, -1)

            start != null && start >= size -> {
                exchange.responseHeaders["Content-Range"] = listOf("bytes */$size")
                exchange.sendResponseHeaders(416, -1)
            }

            else -> {
                val end = if (isProbe && start != null) 1 else size
                val rest = page.bytes.copyOfRange(start ?: 0, end)
                if (start != null) exchange.responseHeaders["Content-Range"] = listOf("bytes $start-${end - 1}/$size")
                // 0 stands for an answer in pieces, without a size.
                exchange.sendResponseHeaders(if (start != null) 206 else 200, if (tellsSize) rest.size.toLong() else 0)
                val sent = if (isProbe) null else breakAfter.removeFirstOrNull()
                exchange.responseBody.write(rest, 0, sent?.coerceAtMost(rest.size) ?: rest.size)
                exchange.responseBody.flush()
            }
        }
        // Without all of the promised bytes, this breaks the connection.
        exchange.close()
    }

    override fun close() = server.stop(0)
}
