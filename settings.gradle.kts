import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.HexFormat
import java.util.Properties

pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven(url = "https://api.xposed.info/")
        // The launcher's patch engine.
        maven(url = "https://git.reseam.app/api/packages/reseam/maven") {
            mavenContent { includeGroup("app.reseam") }
        }
    }
}

rootProject.name = "Veylcord"
include(":android")
include(":android:api")
include(":bundle")
include(":core")
include(":ios")

/**
 * The command line tool that packs the patch bundle, for the engine version in `android/patches/settings.gradle.kts`.
 * Upgrade the digests together with it. There is no tool for other systems.
 */
fun reseam(): File? {
    val system = System.getProperty("os.name")
    val (name, digest) = when {
        System.getProperty("os.arch") !in setOf("amd64", "x86_64") -> return null
        system.startsWith("Windows") ->
            "reseam-windows-x64.exe" to "aadf07d60cbcbe0edc7c1f161b40a22b655dd1a7e8fddefac57c068c9b2596d3"
        system == "Linux" ->
            "reseam-linux-x64" to "cdc3f4069298134ea019124d1755afbb0a51d64ddb04c0111e45e51fc8a9a1a5"
        else -> return null
    }
    val version = Regex("""id\("app\.reseam\.workspace"\) version "(.+)"""")
        .find(file("android/patches/settings.gradle.kts").readText())!!.groupValues[1]
    val tool = gradle.gradleUserHomeDir.resolve("caches/veylcord/reseam/$version/$name")
    if (tool.isFile) return tool

    val bytes = URI("https://github.com/Reseam/reseam/releases/download/v$version/$name").toURL().readBytes()
    val actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes))
    check(actual == digest) { "$name $version has SHA-256 $actual, expected $digest" }
    tool.parentFile.mkdirs()
    val temporary = File.createTempFile(name, null, tool.parentFile)
    temporary.writeBytes(bytes)
    temporary.setExecutable(true)
    check(temporary.renameTo(tool) || tool.isFile) { "$tool can't be saved" }
    return tool
}

// The launcher has the patches inside. Both need the tool, so builds of other modules leave them out.
val wantsPatches = gradle.startParameter.taskNames.let { tasks ->
    tasks.isEmpty() || tasks.any { !it.contains(':') || it.contains("launcher") || it.contains("android-patches") }
}
val hasOwnReseam = System.getenv("RESEAM_BIN")?.isNotBlank() == true
val reseam = if (wantsPatches && !hasOwnReseam) reseam() else null

if (hasOwnReseam || reseam != null) {
    val signing = Properties().apply {
        file("signing.properties").takeIf { it.isFile }?.reader()?.use { load(it) }
    }
    // Any key will do without a release key, as the launcher trusts the one that its own patches are signed with.
    val ownKey = gradle.gradleUserHomeDir.resolve("caches/veylcord/reseam/bundle-signing.key")
    val key = signing.getProperty("PATCHES_KEY_FILE") ?: ownKey.path
    if (key == ownKey.path && !ownKey.isFile) {
        ownKey.parentFile.mkdirs()
        ownKey.writeBytes(ByteArray(32).also(SecureRandom()::nextBytes))
    }
    // android/patches reads these as Gradle properties. RESEAM_BUNDLE_KEY, the release workflow's key, comes first.
    gradle.startParameter.projectProperties = gradle.startParameter.projectProperties + listOfNotNull(
        reseam?.let { "reseam.bin" to it.path },
        "reseam.signingKey" to key,
    )
    includeBuild("android/patches") { name = "android-patches" }
    include(":launcher")
}

// cursed system for ios on linux
if (!System.getProperty("os.name").equals("Mac OS X", ignoreCase = true)) {
    val wantsIos = gradle.startParameter.taskNames.any { task ->
        if (task.startsWith("-")) return@any false
        task.contains("ios", ignoreCase = true) ||
            task.contains("konan", ignoreCase = true) ||
            task.contains("tweak", ignoreCase = true) ||
            !task.contains(':')
    }
    if (wantsIos) {
        gradle.beforeProject {
            extensions.extraProperties.set("veylcord.appleTargets", "true")
        }
    }
}
