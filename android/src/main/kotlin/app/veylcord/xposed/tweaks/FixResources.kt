package app.veylcord.xposed.tweaks

import android.content.res.Resources
import app.veylcord.xposed.VeylcordConstants
import app.veylcord.xposed.hook
import app.veylcord.xposed.method
import app.veylcord.xposed.tweak

/**
 * Hooks [Resources.getIdentifier] to rewrite the package name to `com.discord` when the host app was repackaged.
 */
val fixResources by tweak {
    val hostPkg = appInfo.packageName
    if (hostPkg == VeylcordConstants.TARGET_PACKAGE) return@tweak

    Resources::class.java.method(
        "getIdentifier",
        String::class.java,
        String::class.java,
        String::class.java,
    ).hook {
        before {
            if (args[2] == hostPkg) args[2] = VeylcordConstants.TARGET_PACKAGE
        }
    }
}
