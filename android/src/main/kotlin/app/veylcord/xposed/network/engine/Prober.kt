package app.veylcord.xposed.network.engine

import java.io.IOException
import java.net.InetAddress
import java.net.SocketTimeoutException
import java.net.URI
import java.net.UnknownHostException
import java.util.concurrent.ExecutionException
import java.util.concurrent.Future
import java.util.concurrent.ThreadLocalRandom
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.ByteString.Companion.encodeUtf8
import okio.ByteString.Companion.toByteString

/**
 * What the checks connect to.
 *
 * Only checks use these names. Which connections the engine handles never depends on a list of hosts or addresses, and
 * the Gateway's host comes from Discord's own answer.
 */
internal class DiscordEndpoints(
    val apiHost: String = "discord.com",
    val gatewayPath: String = "/api/v10/gateway",
    val cdnHost: String = "cdn.discordapp.com",
    val port: Int = 443,
)

/** How one check went. */
internal class Check(val failure: ConnectionException?, val durationMs: Long, val detail: String? = null) {
    val ok get() = failure == null
}

/** How Discord's services can be reached with a [strategy]. A null check didn't run. */
internal class ProbeResult(
    val strategy: Strategy,
    val lookup: Check,
    val api: Check? = null,
    val gateway: Check? = null,
    val cdn: Check? = null,
) {
    /** Logging in and chatting works. */
    val usable get() = api?.ok == true && gateway?.ok == true

    /** Everything works, or what doesn't has reasons other than filtering. */
    val complete get() = usable && cdn?.failure?.failure?.looksBlocked != true

    val failure: ConnectionException?
        get() = lookup.failure ?: api?.failure ?: gateway?.failure ?: cdn?.failure
}

/**
 * Checks whether Discord can really be reached: its API has to answer, and its Gateway has to open a WebSocket and
 * greet us, all with valid certificates. The checks carry no account data.
 */
internal class Prober(
    private val connector: TlsConnector,
    private val workers: Workers,
    private val endpoints: DiscordEndpoints = DiscordEndpoints(),
    private val userAgent: String? = System.getProperty("http.agent"),
) {
    val apiHost get() = endpoints.apiHost

    fun probe(
        strategy: Strategy,
        cancellation: Cancellation,
        resolve: (host: String) -> List<InetAddress>,
    ): ProbeResult {
        var apiAddresses = emptyList<InetAddress>()
        val lookup = check {
            apiAddresses = resolve(endpoints.apiHost)
            null
        }
        if (!lookup.ok) return ProbeResult(strategy, lookup)

        fun open(host: String, addresses: List<InetAddress>, port: Int = endpoints.port) =
            connector.open(host, addresses, port, strategy, cancellation)

        val cdn = workers.submit {
            check {
                open(endpoints.cdnHost, resolve(endpoints.cdnHost)).use {
                    "HTTP ${it.exchange("HEAD", endpoints.cdnHost, "/", headers()).status}"
                }
            }
        }

        var gatewayUrl: URI? = null
        val api = check {
            open(endpoints.apiHost, apiAddresses).use {
                val response = it.exchange("GET", endpoints.apiHost, endpoints.gatewayPath, headers())
                if (response.status != 200) {
                    throw ConnectionException(Failure.PROTOCOL, message = "The API answered with HTTP ${response.status}")
                }
                gatewayUrl = parseGatewayUrl(response.body)
                "HTTP 200"
            }
        }
        val gateway = gatewayUrl?.let { url ->
            check {
                val port = if (url.port == -1) 443 else url.port
                open(url.host, resolve(url.host), port).use { it.greetGateway(url.host) }
            }
        }
        return ProbeResult(strategy, lookup, api, gateway, cdn.result())
    }

    private fun headers() = buildMap {
        put("Accept", "*/*")
        userAgent?.let { put("User-Agent", it) }
    }

    private fun parseGatewayUrl(body: ByteArray): URI {
        val url = URI(Json.parseToJsonElement(body.decodeToString()).jsonObject.getValue("url").jsonPrimitive.content)
        if (url.scheme != "wss" || url.host == null) throw ConnectionException(Failure.PROTOCOL)
        return url
    }

    /** Opens a WebSocket (RFC 6455) and waits for the Gateway's Hello. Nothing is sent, so there's no session. */
    private fun TlsConnection.greetGateway(host: String): String {
        val nonce = ByteArray(16).also(ThreadLocalRandom.current()::nextBytes)
        val key = nonce.toByteString().base64()
        val response = exchange(
            "GET", host, "/?v=10&encoding=json",
            headers() + mapOf(
                "Connection" to "Upgrade",
                "Upgrade" to "websocket",
                "Sec-WebSocket-Version" to "13",
                "Sec-WebSocket-Key" to key,
            ),
        )
        val accept = (key + WEBSOCKET_GUID).encodeUtf8().sha1().base64()
        if (response.status != 101 || response.headers["sec-websocket-accept"] != accept) {
            throw ConnectionException(
                Failure.PROTOCOL,
                message = "The Gateway refused the WebSocket with HTTP ${response.status}",
            )
        }

        val head = input.readExactly(2)
        if (head[0].toInt() and 0x0f != OPCODE_TEXT) throw ConnectionException(Failure.PROTOCOL)
        val size = when (val short = head[1].toInt() and 0x7f) {
            126 -> input.readExactly(2).fold(0) { size, byte -> (size shl 8) or (byte.toInt() and 0xff) }
            127 -> throw ConnectionException(Failure.PROTOCOL)
            else -> short
        }
        val hello = Json.parseToJsonElement(input.readExactly(size).decodeToString()).jsonObject
        if (hello["op"]?.jsonPrimitive?.int != GATEWAY_OP_HELLO) throw ConnectionException(Failure.PROTOCOL)

        // A masked close frame with status 1000.
        output.write(byteArrayOf(0x88.toByte(), 0x82.toByte(), 0, 0, 0, 0, 0x03, 0xe8.toByte()))
        output.flush()
        return "WebSocket open"
    }

    private companion object {
        const val WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
        const val OPCODE_TEXT = 1
        const val GATEWAY_OP_HELLO = 10
    }
}

/** Runs and times a check. Whatever it throws becomes its failure. */
internal fun check(block: () -> String?): Check {
    val startedAt = System.nanoTime()
    var detail: String? = null
    val failure = try {
        detail = block()
        null
    } catch (e: ConnectionException) {
        e
    } catch (e: SocketTimeoutException) {
        ConnectionException(Failure.TIMEOUT, e)
    } catch (e: UnknownHostException) {
        ConnectionException(Failure.LOOKUP, e)
    } catch (e: IOException) {
        ConnectionException(Failure.RESET, e)
    } catch (e: RuntimeException) {
        // Unexpected JSON, or similar.
        ConnectionException(Failure.PROTOCOL, e)
    }
    return Check(failure, (System.nanoTime() - startedAt) / 1_000_000, detail)
}

private fun Future<Check>.result(): Check = try {
    get()
} catch (e: ExecutionException) {
    Check(ConnectionException(Failure.PROTOCOL, e.cause), 0)
}
