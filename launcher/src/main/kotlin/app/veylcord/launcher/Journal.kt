package app.veylcord.launcher

import java.io.File
import java.io.IOException
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.Executor

/**
 * What the launcher did lately, for someone who helps with a problem.
 *
 * It stays on the phone until the user copies it. Nothing in it may say who the user is,
 * and [withoutSecrets] takes out addresses that are only for this phone.
 */
internal class Journal(
    private val file: File,
    private val writer: Executor,
    private val now: () -> ZonedDateTime = { ZonedDateTime.now(ZoneId.systemDefault()) },
) {
    fun add(text: String) {
        val line = "${now().format(TIME)}  ${withoutSecrets(text).replace("\n", "\n    ")}\n"
        writer.execute {
            try {
                if (file.length() > LIMIT) file.writeText(file.readText().takeLast(KEPT).substringAfter('\n'))
                file.appendText(line)
            } catch (_: IOException) {
                // A full disk must not stop the launcher's work.
            }
        }
    }

    fun read(): String = if (file.isFile) file.readText() else ""

    fun clear() = writer.execute { file.delete() }

    private companion object {
        val TIME: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")
        const val LIMIT = 128L * 1024
        const val KEPT = 64 * 1024
    }
}
