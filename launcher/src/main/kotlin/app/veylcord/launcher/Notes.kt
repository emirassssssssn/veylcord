package app.veylcord.launcher

import java.time.Instant
import kotlinx.serialization.Serializable

/** What the maintainers wrote about a release on GitHub. */
internal data class Notes(
    val name: String,
    val publishedAt: Instant?,
    val url: String,
    val groups: List<Group>,
) {
    data class Group(
        val kind: Kind,
        /** The heading, if the launcher has none of its own for it. */
        val title: String?,
        val entries: List<String>,
    )

    enum class Kind { FEATURES, IMPROVEMENTS, FIXES, SECURITY, OTHER }
}

@Serializable
private data class ReleaseAnswer(
    val tag_name: String,
    val html_url: String,
    val name: String? = null,
    val published_at: String? = null,
    val body: String? = null,
)

/** Gets the notes of the latest release of [repository] from GitHub. Returns null if there is no release yet. */
internal fun Opener.fetchNotes(repository: String): Notes? =
    getIfThere("https://api.github.com/repos/$repository/releases/latest") { input ->
        val bytes = input.readAtMost(MAX_BYTES) ?: throw ProblemException(Problem.UPDATE_INVALID, "The notes are too long")
        parseRelease(bytes.decodeToString())
    }

internal fun parseRelease(text: String): Notes = json.decodeFromString<ReleaseAnswer>(text).run {
    Notes(
        name = name?.ifBlank { null } ?: tag_name,
        publishedAt = published_at?.let(Instant::parse),
        url = html_url,
        groups = parseNotes(body.orEmpty()),
    )
}

/**
 * Reads the lists out of [markdown], and sorts them by their headings.
 * That's also the format of the notes that GitHub makes from the labels in .github/release.yml.
 */
internal fun parseNotes(markdown: String): List<Notes.Group> {
    val entries = linkedMapOf<Pair<Notes.Kind, String?>, MutableList<String>>()
    var group: Pair<Notes.Kind, String?>? = Notes.Kind.OTHER to null
    for (raw in COMMENT.replace(markdown, "").lineSequence()) {
        val line = raw.trim()
        val heading = HEADING.matchEntire(line)?.groupValues?.get(1)?.let(::plain)
        if (heading != null) {
            val kind = kindOf(heading)
            group = when {
                heading.equals("New Contributors", ignoreCase = true) -> null
                kind != Notes.Kind.OTHER || heading.lowercase() in GENERAL -> kind to null
                else -> kind to heading
            }
            continue
        }
        val entry = plain(BULLET.replace(line, ""))
        if (entry.isEmpty() || entry.startsWith("Full Changelog")) continue
        entries.getOrPut(group ?: continue, ::mutableListOf) += entry
    }
    return entries.map { (group, texts) -> Notes.Group(group.first, group.second, texts) }.sortedBy { it.kind }
}

private fun kindOf(heading: String): Notes.Kind {
    val words = heading.lowercase()
    return KINDS.entries.firstOrNull { (_, parts) -> parts.any { it in words } }?.key ?: Notes.Kind.OTHER
}

/** Takes the formatting out of a line. */
private fun plain(line: String): String = line
    .replace(AUTHOR, "")
    .replace(IMAGE, "")
    .replace(LINK, "$1")
    .replace(EMPHASIS, "")
    .trim()

/** The first match counts, so "Security fixes" are about security. */
private val KINDS = linkedMapOf(
    Notes.Kind.SECURITY to listOf("secur", "güvenlik"),
    Notes.Kind.FIXES to listOf("fix", "bug", "düzelt"),
    Notes.Kind.IMPROVEMENTS to listOf("improve", "enhance", "iyileştir"),
    Notes.Kind.FEATURES to listOf("feature", "new", "added", "özellik", "yeni"),
)
private val GENERAL = setOf("what's changed", "what’s changed", "other changes", "changes", "changelog")

private val COMMENT = Regex("<!--.*?-->", RegexOption.DOT_MATCHES_ALL)
private val HEADING = Regex("#{1,6}\\s+(.+?)\\s*#*")
private val BULLET = Regex("^([-*+]|\\d+[.)])\\s+")
private val AUTHOR = Regex(" by @\\S+ in https?://\\S+$")
private val IMAGE = Regex("!\\[[^]]*]\\([^)]*\\)")
private val LINK = Regex("\\[([^]]*)]\\([^)]*\\)")
private val EMPHASIS = Regex("\\*\\*|__|`")
private const val MAX_BYTES = 1024 * 1024
