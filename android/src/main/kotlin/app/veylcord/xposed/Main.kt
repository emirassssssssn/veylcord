package app.veylcord.xposed

import android.app.Activity
import android.content.Context
import android.content.pm.ApplicationInfo
import de.robv.android.xposed.IXposedHookLoadPackage
import de.robv.android.xposed.IXposedHookZygoteInit
import de.robv.android.xposed.callbacks.XC_LoadPackage
import app.veylcord.bridge.VeylcordBridge
import app.veylcord.xposed.api.HostScope
import app.veylcord.xposed.tweaks.*
import app.veylcord.xposed.tweaks.base.lifecycleSupport
import app.veylcord.xposed.tweaks.base.scriptLoader
import app.veylcord.xposed.tweaks.bridge.VeylcordBridgeRegistry
import app.veylcord.xposed.tweaks.bridge.additionalBridgeMethods
import app.veylcord.xposed.tweaks.bridge.veylcordBridgeSupport
import app.veylcord.xposed.tweaks.plugins.pluginInstallMethods
import app.veylcord.xposed.tweaks.plugins.pluginLoader
import app.veylcord.xposed.tweaks.plugins.pluginMethods
import app.veylcord.xposed.tweaks.plugins.pluginStates
import app.veylcord.xposed.tweaks.plugins.repos.pluginRepos

private lateinit var modulePath: String

@Suppress("UNUSED")
class Main : IXposedHookLoadPackage, IXposedHookZygoteInit {
    @Volatile
    private var hooked = false

    private val tweaks: List<TweakSpec> = listOf(
        // Framework
        lifecycleSupport,
        veylcordBridgeSupport,
        networkSupport,
        scriptLoader,
        discordVersionRetriever,

        // Static patches
        fixResources,

        // Persistence
        caches,
        pluginStates,
        pluginRepos,

        // Async updater
        devLoader,
        veylcordBundleManifest,

        // Consumers
        recoveryCompanion,
        discordDevSupport,
        additionalBridgeMethods,
        pluginLoader,
        pluginMethods,
        pluginInstallMethods,
        veylcordScriptLoader,
    )

    override fun initZygote(startupParam: IXposedHookZygoteInit.StartupParam) {
        modulePath = startupParam.modulePath
    }

    override fun handleLoadPackage(param: XC_LoadPackage.LoadPackageParam) {
        // Only hook the main process.
        // Discord uses ProcessPhoenix to spawn a ":phoenix" process to restart the app. It will cause concurrency issues.
        if (param.processName != param.packageName) return

        if (hooked) return
        hooked = true

        val ctx = HostScopeImpl(
            modulePath = modulePath,
            appInfo = param.appInfo,
            classLoader = param.classLoader,
        )
        DexFinder.init(param.appInfo, param.classLoader, modulePath)
        for (spec in tweaks) spec.applyTo(ctx)
        DexFinder.release()
    }
}

private class HostScopeImpl(
    override val modulePath: String,
    override val appInfo: ApplicationInfo,
    override val classLoader: ClassLoader,
) : HostScope {
    override val bridge: VeylcordBridge get() = VeylcordBridgeRegistry
    override val dexFinder: DexFinder get() = DexFinder
    override fun withAppContext(block: (Context) -> Unit) = app.veylcord.xposed.tweaks.base.withAppContext(block)
    override fun withAppActivity(block: (Activity) -> Unit) =
        app.veylcord.xposed.tweaks.base.withAppActivity(block)
}