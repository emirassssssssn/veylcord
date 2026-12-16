package app.veylcord.launcher

import java.io.ByteArrayOutputStream
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNull

class ReleaseTest {
    private val certificate = "ab".repeat(32)

    private fun release(format: Int = 1, certificate: String = this.certificate, launcher: Long = 10100, patches: String = "veylcord.reseam") = """
        {
          "format": $format,
          "package": "app.veylcord.xposed",
          "versionName": "1.4.0",
          "versionCode": 10400,
          "certificateSha256": "$certificate",
          "discord": { "versionName": "353.0 - Alpha", "versionCode": 353200 },
          "launcher": { "versionName": "1.2.0", "versionCode": $launcher },
          "files": {
            "app-release.apk": { "url": "https://example.com/a", "size": 5, "sha256": "00" },
            "veylcord-launcher.apk": { "url": "https://example.com/l", "size": 6, "sha256": "01" },
            "$patches": { "url": "https://example.com/r", "size": 7, "sha256": "02" }
          }
        }
    """.trimIndent()

    private fun assertInvalid(block: () -> Unit) {
        assertEquals(Problem.UPDATE_INVALID, assertFailsWith<ProblemException>(block = block).problem)
    }

    @Test
    fun `only newer versions are updates`() {
        val update = assertIs<Update.Parts>(findUpdate(release(), 10300, 10100, certificate))
        assertEquals("1.4.0", update.versionName)
        assertEquals(DiscordVersion("353.0 - Alpha", 353200), update.discord)
        assertEquals("https://example.com/a", update.module.url)
        assertEquals("https://example.com/r", update.patches.url)

        assertNull(findUpdate(release(), 10400, 10100, certificate))
        assertNull(findUpdate(release(), 10500, 10200, certificate))
    }

    @Test
    fun `a new launcher comes first`() {
        val text = release(launcher = 10200)
        val update = assertIs<Update.Launcher>(findUpdate(text, 10300, 10100, certificate))
        assertEquals("https://example.com/l", update.file.url)
        assertIs<Update.Parts>(findUpdate(text, 10300, 10200, certificate))
        assertNull(findUpdate(text, 10400, 10200, certificate))
    }

    @Test
    fun `releases that can't be trusted are refused`() {
        assertInvalid { findUpdate(release(format = 2), 10300, 10100, certificate) }
        assertInvalid { findUpdate(release(certificate = "cd".repeat(32)), 10300, 10100, certificate) }
        assertInvalid { findUpdate(release(patches = "other"), 10300, 10100, certificate) }
        assertInvalid { findUpdate("<html>", 10300, 10100, certificate) }
        assertInvalid { findUpdate("{}", 10300, 10100, certificate) }
    }

    @Test
    fun `downloads have an exact size`() {
        val data = ByteArray(100_000) { it.toByte() }
        fun copy(size: Long): Pair<ByteArray, String> {
            val output = ByteArrayOutputStream()
            val digest = data.inputStream().copyExactly(size, output::write) {}
            return output.toByteArray() to digest
        }

        val (copied, digest) = copy(data.size.toLong())
        assertContentEquals(data, copied)
        assertEquals(sha256(data), digest)
        assertInvalid { copy(data.size - 1L) }
        assertInvalid { copy(data.size + 1L) }

        assertContentEquals(data, data.inputStream().readAtMost(data.size))
        assertNull(data.inputStream().readAtMost(data.size - 1))
    }

    @Test
    fun `addresses have to be HTTPS`() {
        assertInvalid { https.open("http://example.com/update.json") }
        assertInvalid { https.open("file:/update.json") }
    }

    @Test
    fun `changes are read from GitHub's answer`() {
        // Without the parts of the real answer that the launcher skips.
        val text = """
            [
              {
                "sha": "7fd1a60b01f91b314f59955a4e4d4e80d8edf11d",
                "commit": {
                  "author": { "name": "The Octocat", "email": "octocat@nowhere.com", "date": "2012-03-06T23:06:50Z" },
                  "message": "Merge pull request #6\n\nNew line at end of file."
                },
                "html_url": "https://github.com/octocat/Hello-World/commit/7fd1a60b01f91b314f59955a4e4d4e80d8edf11d",
                "author": { "login": "octocat", "id": 583231 }
              },
              {
                "sha": "553c2077f0edc3d5dc5d17262f6aa498e69d6f8e",
                "commit": { "author": { "name": "cameronmcefee", "date": "2011-01-26T19:06:08Z" }, "message": "first commit" },
                "html_url": "https://github.com/octocat/Hello-World/commit/553c2077f0edc3d5dc5d17262f6aa498e69d6f8e",
                "author": null
              }
            ]
        """.trimIndent()
        val (first, second) = parseChanges(text)
        assertEquals(listOf("octocat", "7fd1a60", "Merge pull request #6"), listOf(first.author, first.id, first.title))
        assertEquals("2012-03-06T23:06:50Z", first.time.toString())
        assertEquals("cameronmcefee", second.author)
    }
}
