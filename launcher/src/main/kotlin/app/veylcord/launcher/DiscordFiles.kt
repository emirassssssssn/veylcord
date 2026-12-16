package app.veylcord.launcher

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.zip.ZipFile

/**
 * Gets the APKs out of files that the user picked: APKs, or archives with a base APK and its splits.
 * For when the download doesn't work. They still need [checkedApks].
 */
internal fun copyPicked(uris: List<Uri>, context: Context, directory: File): List<File> =
    uris.flatMapIndexed { index, uri ->
        interruptible()
        val file = File(directory, "picked-$index")
        val input = try {
            context.contentResolver.openInputStream(uri)
        } catch (e: Exception) {
            // Android only lets the launcher read them for as long as the screen is open on which they were chosen.
            throw ProblemException(Problem.NO_ACCESS, "The file can't be opened", e)
        }
        (input ?: throw ProblemException(Problem.NO_ACCESS, "The file can't be opened")).copyTo(file)
        unpack(file, directory)
    }

/** Returns [file] itself if it's an APK, or the APKs inside of it. They get new names, as theirs can't be trusted. */
internal fun unpack(file: File, directory: File): List<File> {
    val zip = try {
        ZipFile(file)
    } catch (e: IOException) {
        throw ProblemException(Problem.NOT_AN_APK, "The file isn't an APK or an archive", e)
    }
    return zip.use {
        if (zip.getEntry("AndroidManifest.xml") != null) return listOf(file)
        zip.entries().asSequence()
            .filter { !it.isDirectory && it.name.endsWith(".apk", ignoreCase = true) }
            .mapIndexed { index, entry ->
                File(directory, "${file.name}-$index.apk").also { zip.getInputStream(entry).copyTo(it) }
            }
            .toList()
            .ifEmpty { throw ProblemException(Problem.NOT_AN_APK, "The archive has no APKs") }
    }
}

/**
 * Makes sure that [files] are [version] of Discord, with Discord's signature, and gives them their usual names.
 * Returns the base APK first. [onCheck] gets each file's name, with how many bytes have passed and how many there are.
 */
internal fun checkedApks(
    files: List<File>,
    version: DiscordVersion,
    signers: Set<String> = Discord.CERTIFICATES,
    onCheck: (String, Long, Long) -> Unit = { _, _, _ -> },
): List<File> {
    val apks = files.map { it to readApkInfo(it) }
    if (apks.any { (_, info) -> info.packageName != Discord.PACKAGE }) throw ProblemException(Problem.NOT_DISCORD)
    if (apks.count { (_, info) -> info.split == null } != 1) {
        throw ProblemException(Problem.NO_BASE, "Splits: ${apks.map { (_, info) -> info.split }}")
    }
    var checked = 0L
    for ((file, info) in apks) {
        interruptible()
        onCheck("${info.split ?: "base"}.apk", checked, files.sumOf { it.length() })
        if (info.versionCode != version.code) {
            throw ProblemException(Problem.WRONG_VERSION, "Version ${info.versionCode}, not ${version.code}")
        }
        if (verifiedSigners(file).none { it in signers }) {
            throw ProblemException(Problem.NOT_OFFICIAL, "${info.split ?: "The base APK"} isn't signed by Discord")
        }
        checked += file.length()
    }

    return apks.sortedBy { (_, info) -> info.split.orEmpty() }.distinctBy { (_, info) -> info.split }
        .map { (file, info) ->
            val name = "${info.split ?: "base"}.apk"
            File(file.parentFile, name).also { if (it != file) check(file.renameTo(it)) { "$name can't be renamed" } }
        }
}

private fun InputStream.copyTo(file: File) {
    use { input -> file.outputStream().use { input.copyTo(it) } }
}
