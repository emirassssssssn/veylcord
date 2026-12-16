package app.veylcord.xposed.tweaks

import app.veylcord.xposed.VeylcordConstants
import app.veylcord.xposed.tweak
import app.veylcord.xposed.tweaks.base.InjectorScope
import app.veylcord.xposed.tweaks.base.registerScriptInjector

/**
 * Loads the Veylcord bundle shipped in this module's APK. Depends on [app.veylcord.xposed.tweaks.base.scriptLoader].
 *
 * Debug builds can run preloads and a development bundle from [DevLoader] instead.
 */
val veylcordScriptLoader by tweak {
    registerScriptInjector { scope: InjectorScope ->
        runVeylcordScripts(scope)
    }
}

private fun runVeylcordScripts(scope: InjectorScope) {
    val log = scope.tweakLog
    log.i("Running Veylcord scripts...")

    try {
        val devBundle = DevLoader.awaitBundle()

        for (f in DevLoader.preloads()) {
            log.d("Running preload: ${f.absolutePath}")
            scope.runFile(f.absolutePath)
        }

        if (devBundle != null) {
            log.i("Loading development bundle: ${devBundle.absolutePath}")
            scope.runFile(devBundle.absolutePath)
        } else {
            scope.runAsset(VeylcordConstants.BUNDLE_ASSET)
        }
    } catch (e: Throwable) {
        log.e("Unable to run Veylcord scripts", e)
    }
}
