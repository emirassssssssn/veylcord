package app.veylcord.xposed

object VeylcordConstants {
    const val TARGET_PACKAGE = "com.discord"

    const val FILES_DIR = "files/veylcord"
    const val CACHE_DIR = "cache/veylcord"
    const val MAIN_SCRIPT_FILE = "bundle.js"
    const val BUNDLE_MANIFEST_FILE = "manifest.json"
    const val PRELOADS_DIR = "preloads"

    const val LOADER_NAME = "VeylcordAndroid"
    val LOADER_VERSION
        get() = BuildConfig.VERSION_NAME
    val USER_AGENT
        get() = "VeylcordAndroid/$LOADER_VERSION"

    /**
     * Hermes bundle shipped inside this APK's `assets/` directory, built by the `:bundle` project.
     * Loaded by [app.veylcord.xposed.tweaks.veylcordScriptLoader].
     */
    const val BUNDLE_ASSET = "assets://veylcord.bundle"
}

/**
 * Hermes bytecode assets shipped inside the Xposed module APK.
 */
val scriptAssets = emptyList<String>()
