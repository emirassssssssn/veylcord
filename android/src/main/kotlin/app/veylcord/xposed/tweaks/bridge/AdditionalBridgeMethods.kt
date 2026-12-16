package app.veylcord.xposed.tweaks.bridge

import app.veylcord.bridge.asDelegate
import app.veylcord.reloadApp
import app.veylcord.xposed.api.registerNativeMethod
import app.veylcord.xposed.openFileGuarded
import app.veylcord.xposed.tweak
import java.io.File

/**
 * `veylcord.fs.*` + `veylcord.app.*` bridge methods.
 */
val additionalBridgeMethods by tweak {
    registerNativeMethod("veylcord.app.reload") {
        reloadApp()
    }

    withAppContext { ctx ->
        registerNativeMethod("veylcord.fs.getConstants") {
            mapOf(
                "data" to ctx.dataDir.absolutePath,
                "files" to ctx.filesDir.absolutePath,
                "cache" to ctx.cacheDir.absolutePath,
            )
        }

        registerNativeMethod("veylcord.fs.delete") { args ->
            val argv = args.asDelegate()
            val path by argv.string()
            val f = File(path)
            if (f.isDirectory) f.deleteRecursively() else f.delete()
        }

        registerNativeMethod("veylcord.fs.exists") { args ->
            val argv = args.asDelegate()
            val path by argv.string()
            File(path).exists()
        }

        registerNativeMethod("veylcord.fs.read") { args ->
            val argv = args.asDelegate()
            val path by argv.string()
            val file = File(path).also { it.openFileGuarded() }
            file.bufferedReader().use { it.readText() }
        }

        registerNativeMethod("veylcord.fs.write") { args ->
            val argv = args.asDelegate()
            val path by argv.string()
            val contents by argv.string()
            File(path).apply {
                if (isDirectory) throw Error("Path is a directory: $path")
                parentFile?.mkdirs()
                writeText(contents)
            }

            null
        }
    }
}
