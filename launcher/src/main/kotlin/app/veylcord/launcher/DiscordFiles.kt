package app.veylcord.launcher

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.zip.ZipFile

/**
 * Gets Discord's original APKs out of files that the user picked: APKs, or archives with a base APK and its splits.
 * For when the download doesn't work. Returns the base APK first.
 */
internal fun pickedApks(uris: List<Uri>, context: Context, directory: File, version: DiscordVersion): List<File> {
    val files = uris.flatMapIndexed { index, uri ->
        val file = File(directory, "picked-$index")
        val input = context.contentResolver.openInputStream(uri) ?: throw IOException("The file can't be opened")
        input.copyTo(file)
        unpack(file, directory)
    }
    return checkedApks(files, version)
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

/** Makes sure that [files] are [version] of Discord, with Discord's signature, and gives them their usual names. */
internal fun checkedApks(
    files: List<File>,
    version: DiscordVersion,
    signers: Set<String> = Discord.CERTIFICATES,
): List<File> {
    val apks = files.map { it to readApkInfo(it) }
    if (apks.any { (_, info) -> info.packageName != Discord.PACKAGE }) throw ProblemException(Problem.NOT_DISCORD)
    if (apks.count { (_, info) -> info.split == null } != 1) {
        throw ProblemException(Problem.NO_BASE, "Splits: ${apks.map { (_, info) -> info.split }}")
    }
    for ((file, info) in apks) {
        if (info.versionCode != version.code) {
            throw ProblemException(Problem.WRONG_VERSION, "Version ${info.versionCode}, not ${version.code}")
        }
        if (verifiedSigners(file).none { it in signers }) {
            throw ProblemException(Problem.NOT_OFFICIAL, "${info.split ?: "The base APK"} isn't signed by Discord")
        }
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
