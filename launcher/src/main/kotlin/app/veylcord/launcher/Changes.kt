package app.veylcord.launcher

import java.time.Instant
import kotlinx.serialization.Serializable

/** A change to Veylcord, for the list of what is new. */
internal data class Change(val author: String, val id: String, val time: Instant, val title: String, val url: String)

/** The part of GitHub's answer that the launcher needs. */
@Serializable
private data class CommitAnswer(val sha: String, val html_url: String, val commit: Commit, val author: User? = null) {
    @Serializable
    data class Commit(val message: String, val author: Signature)

    @Serializable
    data class Signature(val name: String, val date: String)

    @Serializable
    data class User(val login: String)
}

/** Gets the latest commits of [repository] from GitHub. */
internal fun Opener.fetchChanges(repository: String): List<Change> =
    get("https://api.github.com/repos/$repository/commits?per_page=$COUNT") { input ->
        val bytes = input.readAtMost(MAX_BYTES) ?: throw ProblemException(Problem.UPDATE_INVALID, "Too many commits")
        parseChanges(bytes.decodeToString())
    }

internal fun parseChanges(text: String): List<Change> = json.decodeFromString<List<CommitAnswer>>(text).map {
    Change(
        // Not everyone who makes a commit has a GitHub account.
        author = it.author?.login ?: it.commit.author.name,
        id = it.sha.take(ID_LENGTH),
        time = Instant.parse(it.commit.author.date),
        title = it.commit.message.lineSequence().first(),
        url = it.html_url,
    )
}

private const val COUNT = 20
private const val ID_LENGTH = 7
private const val MAX_BYTES = 1024 * 1024
