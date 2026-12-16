package app.veylcord.xposed.network.engine

private const val RECORD_HEADER = 5
private const val HANDSHAKE_HEADER = 4
private const val CONTENT_TYPE_HANDSHAKE = 0x16
private const val HANDSHAKE_CLIENT_HELLO = 0x01
private const val HANDSHAKE_SERVER_HELLO = 0x02
private const val EXTENSION_SERVER_NAME = 0
private const val EXTENSION_SUPPORTED_VERSIONS = 43
private const val RANDOM = 32

/**
 * Where the interesting parts of a TLS ClientHello sit in the bytes a TLS stack is about to send.
 *
 * The ClientHello is the only unencrypted message we ever look at, and only these offsets leave this class.
 * All offsets are relative to the start of the record header.
 */
internal class ClientHello private constructor(
    /** End of the first TLS record. May lie beyond the available bytes. */
    val recordEnd: Int,
    /** Range of the server name, or null if there is none (connections to an IP address) or it isn't available. */
    val serverName: IntRange?,
) {
    companion object {
        /** Parses the ClientHello at the start of the given bytes, or returns null if they are anything else. */
        fun parse(buf: ByteArray, off: Int, len: Int): ClientHello? {
            if (len < RECORD_HEADER + HANDSHAKE_HEADER) return null

            fun u8(at: Int) = buf[off + at].toInt() and 0xff
            fun u16(at: Int) = (u8(at) shl 8) or u8(at + 1)

            if (u8(0) != CONTENT_TYPE_HANDSHAKE || u8(1) != 3 || u8(5) != HANDSHAKE_CLIENT_HELLO) return null

            val recordEnd = RECORD_HEADER + u16(3)
            val end = minOf(len, recordEnd)
            return ClientHello(recordEnd, findServerName(end, ::u8, ::u16))
        }

        private inline fun findServerName(end: Int, u8: (Int) -> Int, u16: (Int) -> Int): IntRange? {
            // Version and random, then three length-prefixed fields: session ID, cipher suites, and compression methods.
            var at = RECORD_HEADER + HANDSHAKE_HEADER + 2 + RANDOM
            if (at + 1 > end) return null
            at += 1 + u8(at)
            if (at + 2 > end) return null
            at += 2 + u16(at)
            if (at + 1 > end) return null
            at += 1 + u8(at)
            if (at + 2 > end) return null
            val extensionsEnd = minOf(end, at + 2 + u16(at))
            at += 2

            while (at + 4 <= extensionsEnd) {
                val type = u16(at)
                val size = u16(at + 2)
                at += 4
                if (type == EXTENSION_SERVER_NAME) {
                    // List length (2), name type (1), name length (2), name.
                    if (at + 5 > extensionsEnd) return null
                    val start = at + 5
                    val nameEnd = start + u16(at + 3)
                    return if (nameEnd <= extensionsEnd && nameEnd > start) start until nameEnd else null
                }
                at += size
            }
            return null
        }
    }
}

/** The start of a server's answer to a ClientHello, which isn't encrypted either. */
internal object ServerHello {
    /**
     * Whether the [answer] can't be for this [hello], because the server got a [Decoy] instead.
     *
     * Since TLS 1.3, servers repeat the session ID that they got (RFC 8446, 4.1.3).
     */
    fun isForSomeoneElse(answer: ByteArray, hello: ByteArray): Boolean {
        val at = RECORD_HEADER + HANDSHAKE_HEADER + 2 + RANDOM
        if (answer.size <= at || hello.size <= at) return false
        if (answer[0].toInt() != CONTENT_TYPE_HANDSHAKE || answer[RECORD_HEADER].toInt() != HANDSHAKE_SERVER_HELLO) return false

        val end = at + 1 + (answer[at].toInt() and 0xff)
        if (answer.size < end || hello.size >= end && (at until end).all { answer[it] == hello[it] }) return false
        return hasExtension(answer, end + 3, EXTENSION_SUPPORTED_VERSIONS)
    }

    /** Before TLS 1.3, servers made up an ID of their own. That's when this extension is missing. */
    private fun hasExtension(answer: ByteArray, start: Int, type: Int): Boolean {
        fun u16(at: Int) = (answer[at].toInt() and 0xff shl 8) or (answer[at + 1].toInt() and 0xff)

        if (start + 2 > answer.size) return false
        val end = minOf(answer.size, start + 2 + u16(start))
        var at = start + 2
        while (at + 4 <= end) {
            if (u16(at) == type) return true
            at += 4 + u16(at + 2)
        }
        return false
    }
}
