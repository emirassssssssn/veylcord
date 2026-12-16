package app.veylcord.xposed.tweaks

import app.veylcord.bridge.asDelegate
import app.veylcord.core.toNativeMap
import app.veylcord.xposed.api.registerNativeMethod
import app.veylcord.xposed.network.NetworkController
import app.veylcord.xposed.network.SocketHooks
import app.veylcord.xposed.tweak

/** Null until the app has a context, and if the engine couldn't be set up. */
@Volatile
internal var networkController: NetworkController? = null
    private set

/**
 * Helps the app to reach Discord on networks that block it. See `docs/network-engine.md`.
 *
 * Has to apply before anything connects to the internet.
 */
val networkSupport by tweak {
    registerNativeMethod("veylcord.network.getReport") {
        networkController?.engine?.report()?.toNativeMap()
    }

    registerNativeMethod("veylcord.network.getReportText") {
        networkController?.engine?.report()?.toText()
    }

    registerNativeMethod("veylcord.network.setEnabled") {
        val enabled by it.asDelegate().boolean()
        networkController?.run { if (enabled) turnOn() else turnOff() }
    }

    registerNativeMethod("veylcord.network.setSecureDns") {
        val allowed by it.asDelegate().boolean()
        networkController?.engine?.setSecureDns(allowed)
    }

    registerNativeMethod("veylcord.network.recheck") {
        networkController?.engine?.recheck()
    }

    withAppContext { context ->
        if (networkController != null) return@withAppContext

        val controller = NetworkController(appInfo.dataDir, context, log)
        SocketHooks(controller.engine, controller.desync).install()
        controller.start(context)
        networkController = controller
    }
}
