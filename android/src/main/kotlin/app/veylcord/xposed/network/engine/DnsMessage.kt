package app.veylcord.xposed.network.engine

import java.io.ByteArrayOutputStream
import java.net.IDN
import java.net.InetAddress

/** The answer to a DNS question. An empty [addresses] means the name exists without such a record, or not at all. */
internal class DnsAnswer(val addresses: List<InetAddress>, val ttlSeconds: Long)

/** Encodes and decodes DNS messages (RFC 1035), as far as looking up addresses needs. */
internal object DnsMessage {
    const val TYPE_A = 1
    const val TYPE_AAAA = 28

    private const val CLASS_IN = 1
    private const val HEADER_SIZE = 12
    private const val FLAG_RECURSION_DESIRED = 0x0100
    private const val RCODE_OK = 0
    private const val RCODE_NO_SUCH_NAME = 3

    fun query(host: String, type: Int): ByteArray {
        val out = ByteArrayOutputStream()
        fun u16(value: Int) {
            out.write(value ushr 8)
            out.write(value)
        }

        u16(0) // The ID, which RFC 8484 wants to be zero so that answers can be cached.
        u16(FLAG_RECURSION_DESIRED)
        u16(1)
        repeat(3) { u16(0) }
        for (label in IDN.toASCII(host.removeSuffix(".")).split('.')) {
            val bytes = label.toByteArray(Charsets.US_ASCII)
            require(bytes.size in 1..63) { "Invalid host name" }
            out.write(bytes.size)
            out.write(bytes)
        }
        out.write(0)
        u16(type)
        u16(CLASS_IN)
        return out.toByteArray()
    }

    /** @throws ConnectionException if the message is malformed, or the server couldn't answer. */
    fun answer(message: ByteArray, host: String, type: Int): DnsAnswer = try {
        parse(message, host, type)
    } catch (e: IndexOutOfBoundsException) {
        throw ConnectionException(Failure.PROTOCOL, e)
    }

    private fun parse(message: ByteArray, host: String, type: Int): DnsAnswer {
        fun u8(at: Int) = message[at].toInt() and 0xff
        fun u16(at: Int) = (u8(at) shl 8) or u8(at + 1)
        fun u32(at: Int) = (u16(at).toLong() shl 16) or u16(at + 2).toLong()

        // Names are only skipped: the server already follows aliases, so every address in the answer is for our question.
        fun skipName(start: Int): Int {
            var at = start
            while (true) {
                val size = u8(at)
                if (size == 0) return at + 1
                if (size and 0xc0 == 0xc0) return at + 2
                at += 1 + size
            }
        }

        val isResponse = u8(2) and 0x80 != 0
        val rcode = u8(3) and 0x0f
        if (!isResponse || rcode != RCODE_OK && rcode != RCODE_NO_SUCH_NAME) throw ConnectionException(Failure.PROTOCOL)

        var at = HEADER_SIZE
        repeat(u16(4)) { at = skipName(at) + 4 }

        val addresses = mutableListOf<InetAddress>()
        var ttl = Long.MAX_VALUE
        repeat(u16(6)) {
            at = skipName(at)
            val recordType = u16(at)
            val recordClass = u16(at + 2)
            val recordTtl = u32(at + 4)
            val size = u16(at + 8)
            at += 10
            if (recordClass == CLASS_IN) {
                ttl = minOf(ttl, recordTtl)
                if (recordType == type && size == if (type == TYPE_A) 4 else 16) {
                    addresses += InetAddress.getByAddress(host, message.copyOfRange(at, at + size))
                }
            }
            at += size
        }
        return DnsAnswer(addresses, if (addresses.isEmpty()) 0 else ttl)
    }
}
