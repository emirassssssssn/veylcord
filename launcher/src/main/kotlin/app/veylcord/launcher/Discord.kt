package app.veylcord.launcher

import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import java.io.File
import java.time.Instant
import java.util.zip.ZipFile

internal object Discord {
    const val PACKAGE = "com.discord"

    /** What Discord signs its app with, from https://discord.com/.well-known/assetlinks.json. */
    val CERTIFICATES = setOf(
        "3c39d23cf9367849a5c699395647fe0e5bfea5a1f1f40d8c717ddc70f8bfa113",
        "9903caadd39cb40b6a3ecb33c42cb885651dc4a8eaae27cc66569de86bddfc62",
    )

    /**
     * Servers that send the APKs which Google Play has, also of older versions. They belong to other mods' projects,
     * and nothing from them is used without Discord's own signature. The second one is for when the first is down.
     */
    val MIRRORS = listOf("https://proxy.vd.ushie.dev", "https://tracker.vendetta.rocks")
}

/** A version of Discord, such as 352.6 - Alpha, which is 352206. */
internal data class DiscordVersion(val name: String, val code: Long) {
    /** Without the dash, as in 352.6 Alpha. */
    val label: String get() = name.replace(" - ", " ")
}

/** The modded Discord's own package name, so it's a second app next to the original. As in android/patches. */
internal const val VEYLCORD_PACKAGE = "app.veylcord"

/** Veylcord's module, which runs inside Discord. */
internal const val MODULE_PACKAGE = "app.veylcord.xposed"

private const val MODULES = "assets/lspatch/modules"

/** The modded Discord on this phone. */
internal data class Installed(
    val discord: DiscordVersion,
    /** The Veylcord version that it has. */
    val module: ApkInfo?,
    /** Whether this launcher signed it, so it can be updated without removing it first. */
    val ours: Boolean,
    val app: AppFacts? = null,
)

/** What Android knows about the installed app. */
internal data class AppFacts(
    val name: String,
    val packageName: String,
    val installedAt: Instant,
    val updatedAt: Instant,
    /** The size of its APKs. What the app has saved since then isn't part of it. */
    val bytes: Long,
    val apks: List<String>,
    /** The SHA-256 digest of what it's signed with. */
    val certificate: String?,
    val minSdk: Int,
    val targetSdk: Int,
)

/** Finds the modded Discord. [ownCertificate] is the digest of what this launcher signs with, if it has a key. */
internal fun findInstalled(packages: PackageManager, ownCertificate: String?): Installed? {
    val info = try {
        packages.getPackageInfo(VEYLCORD_PACKAGE, PackageManager.GET_SIGNING_CERTIFICATES)
    } catch (_: PackageManager.NameNotFoundException) {
        return null
    }
    return Installed(
        discord = DiscordVersion(info.versionName.orEmpty(), info.longVersionCode),
        module = runCatching { embeddedModule(File(info.applicationInfo!!.sourceDir)) }.getOrNull(),
        ours = ownCertificate != null && packages.hasSigningCertificate(
            VEYLCORD_PACKAGE,
            ownCertificate.chunked(2).map { it.toInt(16).toByte() }.toByteArray(),
            PackageManager.CERT_INPUT_SHA256,
        ),
        app = factsOf(info, packages),
    )
}

private fun factsOf(info: PackageInfo, packages: PackageManager): AppFacts {
    val app = info.applicationInfo!!
    val apks = (listOf(app.sourceDir) + app.splitSourceDirs.orEmpty()).map(::File)
    return AppFacts(
        name = app.loadLabel(packages).toString(),
        packageName = info.packageName,
        installedAt = Instant.ofEpochMilli(info.firstInstallTime),
        updatedAt = Instant.ofEpochMilli(info.lastUpdateTime),
        bytes = apks.sumOf { it.length() },
        apks = apks.map { it.name },
        certificate = info.signingInfo?.apkContentsSigners?.firstOrNull()?.let { sha256(it.toByteArray()) },
        minSdk = app.minSdkVersion,
        targetSdk = app.targetSdkVersion,
    )
}

/** The version of Veylcord inside of a modded [apk]. */
internal fun embeddedModule(apk: File): ApkInfo? = ZipFile(apk).use { zip ->
    val module = zip.entries().asSequence().firstOrNull {
        // Debug builds have a suffix.
        it.name.startsWith("$MODULES/$MODULE_PACKAGE") && it.name.endsWith(".apk")
    }
    module?.let { readApkInfo(zip.getInputStream(it)) }
}
