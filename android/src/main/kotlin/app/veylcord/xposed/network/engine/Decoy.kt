package app.veylcord.xposed.network.engine

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.util.concurrent.ThreadLocalRandom

/**
 * A ClientHello for a server that nobody blocks, for filtering equipment to find instead of the real one.
 *
 * It never reaches a server, and has nothing of the real one in it.
 */
internal object Decoy {
    private const val SERVER_NAME = "www.w3.org"
    private const val SESSION_ID = 32

    /** A complete ClientHello of exactly [size] bytes, or null if that's too few for one. */
    fun clientHello(size: Int): ByteArray? {
        val extensions = extensions()
        var sessionId = SESSION_ID
        var padding = size - hello(sessionId, extensions, padding = 0).size
        if (padding < 0) return null
        // Padding has a header of 4 bytes itself.
        if (padding in 1..3) {
            sessionId -= 4
            padding += 4
        }
        return hello(sessionId, extensions, padding)
    }

    private fun hello(sessionId: Int, extensions: ByteArray, padding: Int): ByteArray {
        val body = bytes {
            writeShort(0x0303)
            write(random(32))
            writeByte(sessionId)
            write(random(sessionId))
            writeShorts(0x1301, 0x1302, 0x1303, 0xc02b, 0xc02f, 0xc02c, 0xc030)
            writeShort(0x0100)
            writeShort(extensions.size + padding)
            write(extensions)
            if (padding > 0) {
                writeShort(21)
                writeShort(padding - 4)
                write(ByteArray(padding - 4))
            }
        }
        return bytes {
            // The record and the handshake message around it.
            writeByte(0x16)
            writeShort(0x0301)
            writeShort(body.size + 4)
            writeByte(0x01)
            writeByte(0)
            writeShort(body.size)
            write(body)
        }
    }

    private fun extensions() = bytes {
        fun extension(type: Int, content: DataOutputStream.() -> Unit) {
            val bytes = bytes(content)
            writeShort(type)
            writeShort(bytes.size)
            write(bytes)
        }

        extension(0) {
            writeShort(SERVER_NAME.length + 3)
            writeByte(0)
            writeShort(SERVER_NAME.length)
            writeBytes(SERVER_NAME)
        }
        extension(10) { writeShorts(0x001d, 0x0017, 0x0018) }
        extension(13) { writeShorts(0x0403, 0x0804, 0x0401) }
        extension(43) {
            writeByte(4)
            writeShort(0x0304)
            writeShort(0x0303)
        }
        extension(51) {
            writeShort(36)
            writeShort(0x001d)
            writeShort(32)
            write(random(32))
        }
    }

    private fun bytes(write: DataOutputStream.() -> Unit): ByteArray =
        ByteArrayOutputStream().also { DataOutputStream(it).write() }.toByteArray()

    private fun DataOutputStream.writeShorts(vararg values: Int) {
        writeShort(values.size * 2)
        values.forEach(::writeShort)
    }

    private fun random(size: Int) = ByteArray(size).also(ThreadLocalRandom.current()::nextBytes)
}
