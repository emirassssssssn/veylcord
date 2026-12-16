package app.veylcord.launcher

import com.android.apksig.ApkVerifier
import com.android.apksig.internal.apk.AndroidBinXmlParser
import java.io.File
import java.io.InputStream
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.security.cert.X509Certificate
import java.util.zip.ZipFile
import java.util.zip.ZipInputStream

private const val MANIFEST = "AndroidManifest.xml"
private const val VERSION_CODE = android.R.attr.versionCode
private const val VERSION_NAME = android.R.attr.versionName

/** What an APK's manifest says about it. */
internal data class ApkInfo(
    val packageName: String,
    val versionCode: Long,
    val versionName: String?,
    /** The name of the split, or null for the base APK. */
    val split: String?,
)

/** Reads [apk]'s manifest, also of a split, which Android can't read on its own. */
internal fun readApkInfo(apk: File): ApkInfo {
    val manifest = try {
        ZipFile(apk).use { zip -> zip.getEntry(MANIFEST)?.let { zip.getInputStream(it).readBytes() } }
    } catch (e: Exception) {
        throw ProblemException(Problem.NOT_AN_APK, "${apk.name} can't be read", e)
    }
    return parseManifest(manifest ?: throw ProblemException(Problem.NOT_AN_APK, "${apk.name} has no manifest"))
}

/** Reads the manifest of an APK that is inside something else. */
internal fun readApkInfo(apk: InputStream): ApkInfo = ZipInputStream(apk).use { zip ->
    generateSequence { zip.nextEntry }.firstOrNull { it.name == MANIFEST }
        ?: throw ProblemException(Problem.NOT_AN_APK, "There is no manifest")
    parseManifest(zip.readBytes())
}

private fun parseManifest(manifest: ByteArray): ApkInfo {
    try {
        val parser = AndroidBinXmlParser(ByteBuffer.wrap(manifest))
        while (parser.eventType != AndroidBinXmlParser.EVENT_START_ELEMENT || parser.name != "manifest") {
            check(parser.next() != AndroidBinXmlParser.EVENT_END_DOCUMENT) { "There is no manifest tag" }
        }
        val attributes = 0 until parser.attributeCount
        // Android goes by the id of its own attributes. Their names can be missing.
        fun own(id: Int) = attributes.firstOrNull { parser.getAttributeNameResourceId(it) == id }
        fun plain(name: String) = attributes.firstOrNull { parser.getAttributeName(it) == name }
        fun Int?.text() = this?.let(parser::getAttributeStringValue)?.ifEmpty { null }
        return ApkInfo(
            packageName = plain("package").text()!!,
            versionCode = parser.getAttributeIntValue(own(VERSION_CODE)!!).toUInt().toLong(),
            versionName = own(VERSION_NAME).text(),
            split = plain("split").text(),
        )
    } catch (e: Exception) {
        throw ProblemException(Problem.NOT_AN_APK, "The manifest can't be read", e)
    }
}

/**
 * Checks all of [apk] against its signature.
 * Returns the SHA-256 digests of the certificates it's signed with, or nothing if the signature isn't valid.
 */
internal fun verifiedSigners(apk: File): Set<String> {
    val result = try {
        ApkVerifier.Builder(apk).setMinCheckedPlatformVersion(MIN_SDK).build().verify()
    } catch (e: Exception) {
        throw ProblemException(Problem.NOT_AN_APK, "${apk.name} can't be verified", e)
    }
    return if (result.isVerified) result.signerCertificates.mapTo(mutableSetOf()) { it.sha256() } else emptySet()
}

internal fun X509Certificate.sha256(): String = sha256(encoded)

internal fun sha256(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(bytes).toHex()

internal fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }

/** The launcher's own minimum, so a signature that older versions need doesn't matter. */
private const val MIN_SDK = 28
