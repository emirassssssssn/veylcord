package app.veylcord.xposed.network.engine

import java.io.ByteArrayOutputStream

/** A position in the ClientHello to cut at. */
internal enum class Cut {
    /** After the first byte, so the first piece doesn't even look like TLS. */
    FIRST_BYTE,

    /** Right after the first character of the server name. */
    SERVER_NAME_START,

    /** In the middle of the server name, or of the whole message if it has none. */
    SERVER_NAME_MIDDLE,

    /** Before the last byte, so the server can't do anything with the first piece until the second one arrives. */
    LAST_BYTE,
}

/** What happens to the last segment but one, which is the one that filtering equipment wants to see. */
internal enum class Trick {
    /** Makes it expire on its way, so equipment sees the last segment first. The system then sends it again. */
    DISORDER,

    /**
     * Sends a [Decoy] in its place, which passes the equipment and expires right before the server. The system then
     * sends the real one, which looks like a repetition to the equipment.
     */
    DECOY,

    /** Sends a byte of TCP urgent data after it, which the server's TCP stack keeps out of the stream. */
    URGENT,
}

/**
 * A way to send a ClientHello so that filtering equipment can't match the server name in it.
 *
 * Every strategy delivers the exact message the TLS stack produced, in order, to the server's TLS stack. Only its framing
 * changes, which both TLS (RFC 8446, 5.1) and TCP allow, so encryption and certificate validation are unaffected.
 *
 * They are in the order to try them in, the least intrusive ones first.
 */
internal enum class Strategy(
    val id: String,
    /** Cuts that start a new TLS record. */
    val recordCuts: Set<Cut> = emptySet(),
    /** Cuts that start a new TCP segment. */
    val segmentCuts: Set<Cut> = emptySet(),
    val trick: Trick? = null,
    /** How many hops before the server a decoy expires. */
    val decoyMargin: Int = 1,
) {
    /** Leaves the connection alone. */
    DIRECT("direct"),

    RECORD("record", recordCuts = setOf(Cut.SERVER_NAME_MIDDLE)),

    SPLIT("split", segmentCuts = setOf(Cut.FIRST_BYTE, Cut.SERVER_NAME_MIDDLE)),

    RECORD_SPLIT(
        "record-split",
        recordCuts = setOf(Cut.SERVER_NAME_START, Cut.SERVER_NAME_MIDDLE),
        segmentCuts = setOf(Cut.FIRST_BYTE, Cut.SERVER_NAME_START, Cut.SERVER_NAME_MIDDLE),
    ),

    DISORDER("disorder", segmentCuts = setOf(Cut.SERVER_NAME_MIDDLE), trick = Trick.DISORDER),

    SPLIT_DISORDER(
        "split-disorder",
        segmentCuts = setOf(Cut.FIRST_BYTE, Cut.SERVER_NAME_MIDDLE),
        trick = Trick.DISORDER,
    ),

    RECORD_DISORDER(
        "record-disorder",
        recordCuts = setOf(Cut.SERVER_NAME_MIDDLE),
        segmentCuts = setOf(Cut.FIRST_BYTE, Cut.SERVER_NAME_MIDDLE),
        trick = Trick.DISORDER,
    ),

    FAKE("fake", segmentCuts = setOf(Cut.LAST_BYTE), trick = Trick.DECOY),

    RECORD_FAKE(
        "record-fake",
        recordCuts = setOf(Cut.SERVER_NAME_MIDDLE),
        segmentCuts = setOf(Cut.LAST_BYTE),
        trick = Trick.DECOY,
        decoyMargin = 2,
    ),

    RECORD_URGENT(
        "record-urgent",
        recordCuts = setOf(Cut.SERVER_NAME_MIDDLE),
        segmentCuts = setOf(Cut.SERVER_NAME_MIDDLE),
        trick = Trick.URGENT,
    ),
    ;

    /** Cuts the bytes into the segments to send, or returns null if there is nothing to cut. */
    fun segment(hello: ClientHello, buf: ByteArray, off: Int, len: Int): List<ByteArray>? {
        if (this == DIRECT) return null

        // A record can only be reframed when all of it is here.
        val recordCutsAt =
            if (hello.recordEnd <= len) offsets(recordCuts, hello, hello.recordEnd).filter { it > RECORD_HEADER }
            else emptyList()

        val reframed = if (recordCutsAt.isEmpty()) buf.copyOfRange(off, off + len)
        else reframe(buf, off, len, hello.recordEnd, recordCutsAt)

        // Each record cut before an offset pushes it back by one record header. Cutting a segment where a record
        // starts leaves the header with the second piece.
        val segmentCutsAt = offsets(segmentCuts, hello, minOf(len, hello.recordEnd)).map { at ->
            at + recordCutsAt.count { it < at } * RECORD_HEADER
        }
        if (recordCutsAt.isEmpty() && segmentCutsAt.isEmpty()) return null

        val bounds = listOf(0) + segmentCutsAt + reframed.size
        return bounds.zipWithNext { from, to -> reframed.copyOfRange(from, to) }
    }

    private fun offsets(cuts: Set<Cut>, hello: ClientHello, end: Int): List<Int> = cuts.map { cut ->
        val name = hello.serverName
        when (cut) {
            Cut.FIRST_BYTE -> 1
            Cut.SERVER_NAME_START -> if (name != null) name.first + 1 else RECORD_HEADER + 1
            Cut.SERVER_NAME_MIDDLE -> if (name != null) (name.first + name.last + 1) / 2 else (RECORD_HEADER + end) / 2
            Cut.LAST_BYTE -> end - 1
        }
    }.filter { it in 1 until end }.distinct().sorted()

    private fun reframe(buf: ByteArray, off: Int, len: Int, recordEnd: Int, cuts: List<Int>): ByteArray {
        val out = ByteArrayOutputStream(len + cuts.size * RECORD_HEADER)
        (listOf(RECORD_HEADER) + cuts + recordEnd).zipWithNext { from, to ->
            val size = to - from
            out.write(buf, off, 3)
            out.write(size ushr 8)
            out.write(size)
            out.write(buf, off + from, size)
        }
        out.write(buf, off + recordEnd, len - recordEnd)
        return out.toByteArray()
    }

    companion object {
        private const val RECORD_HEADER = 5

        /** What to try for a single connection that the usual strategy didn't get through, each in a different way. */
        val FALLBACKS = listOf(RECORD_SPLIT, RECORD_DISORDER, RECORD_FAKE)

        fun of(id: String?): Strategy? = entries.find { it.id == id }
    }
}
