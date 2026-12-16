package app.veylcord.xposed.tweaks.plugins.internal

import app.veylcord.plugins.API_VERSION
import app.veylcord.plugins.PluginManifest
import app.veylcord.xposed.api.registerNativeMethod

private val manifest = PluginManifest(
    id = "veylcord.example",
    name = "Example Plugin",
    description = "Example plugin.",
    author = "emirassn <1237835085206650953>",
    version = API_VERSION,
)

internal val examplePlugin =
    internalPlugin(manifest, setOf(InternalPluginFlags.INTERNAL, InternalPluginFlags.ESSENTIAL)) {
        start {
            log.i("started in ${appInfo.packageName}")
            registerNativeMethod("veylcord.example.test") { args ->
                log.i("veylcord.example.test($args)")
                null
            }

            registerNativeMethod("veylcord.example.test.error") {
                errors.tryEmit(Exception("Test exception!"))
            }
        }
    }