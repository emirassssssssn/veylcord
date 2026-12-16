package app.veylcord.xposed.network.engine

import kotlin.test.*
import okio.ByteString.Companion.decodeHex

class DnsMessageTest {
    private fun answer(hex: String, type: Int = DnsMessage.TYPE_A) =
        DnsMessage.answer(hex.replace(" ", "").decodeHex().toByteArray(), "www.example.com", type)

    private val question = "03777777 076578616d706c65 03636f6d 00 0001 0001"

    @Test
    fun `encodes the query from RFC 8484`() {
        val expected = "0000 0100 0001 0000 0000 0000 $question".replace(" ", "").decodeHex()
        assertContentEquals(expected.toByteArray(), DnsMessage.query("www.example.com", DnsMessage.TYPE_A))
        assertContentEquals(expected.toByteArray(), DnsMessage.query("www.example.com.", DnsMessage.TYPE_A))
    }

    @Test
    fun `refuses names that don't fit`() {
        assertFailsWith<IllegalArgumentException> { DnsMessage.query("a..b", DnsMessage.TYPE_A) }
        assertFailsWith<IllegalArgumentException> { DnsMessage.query("a".repeat(64) + ".com", DnsMessage.TYPE_A) }
    }

    @Test
    fun `follows aliases, and takes the shortest lifetime`() {
        val alias = "c00c 0005 0001 00000e10 0002 c010"
        val address = "c010 0001 0001 0000003c 0004 c0000201"
        val result = answer("0000 8180 0001 0002 0000 0000 $question $alias $address")
        assertEquals(listOf("192.0.2.1"), result.addresses.map { it.hostAddress })
        assertEquals("www.example.com", result.addresses.single().hostName)
        assertEquals(60, result.ttlSeconds)
    }

    @Test
    fun `reads IPv6 addresses`() {
        val record = "c00c 001c 0001 0000003c 0010 20010db8000000000000000000000001"
        val result = answer("0000 8180 0001 0001 0000 0000 $question $record", DnsMessage.TYPE_AAAA)
        assertEquals(listOf("2001:db8:0:0:0:0:0:1"), result.addresses.map { it.hostAddress })
    }

    @Test
    fun `an unknown name has no addresses`() {
        assertTrue(answer("0000 8183 0001 0000 0000 0000 $question").addresses.isEmpty())
    }

    @Test
    fun `fails on server errors and malformed messages`() {
        for (hex in listOf(
            "0000 8182 0001 0000 0000 0000 $question",
            "0000 0100 0001 0000 0000 0000 $question",
            "0000 8180 0001 0001 0000 0000 $question c00c 0001",
            "0000 8180 0001 0001 0000 0000 $question c00c 0001 0001 0000003c 0004 c0",
            "0000",
        )) assertEquals(Failure.PROTOCOL, assertFailsWith<ConnectionException> { answer(hex) }.failure, hex)
    }
}
