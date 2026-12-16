package app.veylcord.launcher

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

class NotesTest {
    private fun group(kind: Notes.Kind, vararg entries: String, title: String? = null) =
        Notes.Group(kind, title, entries.toList())

    @Test
    fun `notes that GitHub makes are sorted by their labels`() {
        val markdown = """
            <!-- Release notes generated using configuration in .github/release.yml at main -->

            ## What's Changed
            ### Bug Fixes
            * Keep the voice connection by @octocat in https://github.com/veylcord/veylcord/pull/12
            ### New Features
            * Choose a **sound** for each server by @octocat in https://github.com/veylcord/veylcord/pull/13
            ### Security Updates
            - Read [this](https://example.com/page?a=b) first
            ### Documentation
            1. Explain `plugins`
            ### Other Changes
            * Something else

            ## New Contributors
            * @octocat made their first contribution in https://github.com/veylcord/veylcord/pull/12

            **Full Changelog**: https://github.com/veylcord/veylcord/compare/1.6.0...1.7.0
        """.trimIndent()
        assertEquals(
            listOf(
                group(Notes.Kind.FEATURES, "Choose a sound for each server"),
                group(Notes.Kind.FIXES, "Keep the voice connection"),
                group(Notes.Kind.SECURITY, "Read this first"),
                group(Notes.Kind.OTHER, "Explain plugins", title = "Documentation"),
                group(Notes.Kind.OTHER, "Something else"),
            ),
            parseNotes(markdown),
        )
    }

    @Test
    fun `notes without headings stay in their order`() {
        assertEquals(
            listOf(group(Notes.Kind.OTHER, "The first release.", "One", "Two")),
            parseNotes("The first release.\r\n\r\n- One\r\n- Two\r\n"),
        )
        assertEquals(emptyList(), parseNotes(""))
        assertEquals(emptyList(), parseNotes("**Full Changelog**: https://github.com/veylcord/veylcord/commits/1.6.0"))
    }

    @Test
    fun `a release has a name and a date`() {
        val text = """
            {
              "tag_name": "v1.7.0",
              "name": "",
              "html_url": "https://github.com/r",
              "published_at": "2026-12-15T10:00:00Z",
              "body": null,
              "draft": false
            }
        """.trimIndent()
        val notes = parseRelease(text)
        assertEquals("v1.7.0", notes.name)
        assertEquals("2026-12-15T10:00:00Z", notes.publishedAt.toString())
        assertEquals(emptyList(), notes.groups)
    }

    @Test
    fun `no release is something else than no answer`() {
        TestServer().use { server ->
            val opener = Opener { url -> server.open.open(url.replace("https://api.github.com", server.address)) }
            assertNull(opener.fetchNotes("veylcord/veylcord"))

            val path = "/repos/veylcord/veylcord/releases/latest"
            server.pages[path] = TestServer.Page(ByteArray(0), status = 503)
            val failure = assertFailsWith<ProblemException> { opener.fetchNotes("veylcord/veylcord") }
            assertEquals(Problem.UPDATE_UNREACHABLE, failure.problem)

            val answer = """{ "tag_name": "1", "html_url": "https://github.com/r" }"""
            server.pages[path] = TestServer.Page(answer.toByteArray())
            assertEquals("1", opener.fetchNotes("veylcord/veylcord")?.name)
        }
    }
}
