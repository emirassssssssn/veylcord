package app.veylcord.launcher.ui

import android.app.Activity
import android.app.Dialog
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.Window
import android.view.WindowInsets
import android.widget.Toast
import app.veylcord.launcher.Language
import app.veylcord.launcher.LauncherApp
import app.veylcord.launcher.LauncherModel
import app.veylcord.launcher.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel

/** What all of the launcher's screens have in common: the theme, the language, and the place between the system bars. */
internal abstract class ScreenActivity : Activity() {
    protected val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    internal val model: LauncherModel get() = (application as LauncherApp).model

    /** What the screen was made with, to see whether the user has changed it since then. */
    private var look: Any? = null
    private var dialog: Dialog? = null

    override fun attachBaseContext(base: Context) {
        val preferences = (base.applicationContext as LauncherApp).model.preferences
        super.attachBaseContext(Language.wrap(base, preferences))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        if (model.preferences.blackBackground) theme.applyStyle(R.style.Overlay_Black, true)
        look = currentLook()
        super.onCreate(savedInstanceState)
        window.drawBehindBars()
    }

    override fun onResume() {
        super.onResume()
        // The settings can change while this screen waits behind them.
        if (look != currentLook()) recreate()
        model.refresh()
    }

    override fun onDestroy() {
        dialog?.dismiss()
        scope.cancel()
        super.onDestroy()
    }

    private fun currentLook() = model.preferences.run { listOf(blackBackground, language) }

    override fun setContentView(layout: Int) {
        super.setContentView(layout)
        val root = findViewById<View>(R.id.root)
        val dock = findViewById<View>(R.id.dock)
        val scroll = findViewById<View>(R.id.content)
        val dockBottom = dock?.paddingBottom ?: 0
        val scrollBottom = scroll?.paddingBottom ?: 0
        root.setOnApplyWindowInsetsListener { _, insets ->
            val bars = insets.bars
            root.setPadding(bars.left, bars.top, bars.right, 0)
            if (dock != null) dock.setPadding(dock.paddingLeft, dock.paddingTop, dock.paddingRight, dockBottom + bars.bottom)
            else scroll?.setPadding(0, scroll.paddingTop, 0, scrollBottom + bars.bottom)
            insets
        }
    }

    internal fun show(sheet: Sheet) {
        dialog?.dismiss()
        dialog = SheetDialog(this, sheet).apply { show() }
    }

    protected fun open(screen: Class<out ScreenActivity>) = startActivity(Intent(this, screen))

    internal fun open(url: String) = open(Intent(Intent.ACTION_VIEW, Uri.parse(url)), url)

    /** Shows [otherwise] if no app can open [intent]. */
    internal fun open(intent: Intent, otherwise: String) {
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, otherwise, Toast.LENGTH_LONG).show()
        }
    }
}

/** Lets the screen go from edge to edge. Android 15 and above always do. */
internal fun Window.drawBehindBars() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        setDecorFitsSystemWindows(false)
    } else {
        @Suppress("DEPRECATION")
        decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        // The dock is there already, so the buttons don't need a surface of Android's.
        isNavigationBarContrastEnforced = false
        isStatusBarContrastEnforced = false
    }
}

/** How much of each side belongs to the system bars and the camera. */
internal class Bars(val left: Int, val top: Int, val right: Int, val bottom: Int)

internal val WindowInsets.bars: Bars
    get() =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                .run { Bars(left, top, right, bottom) }
        } else {
            @Suppress("DEPRECATION")
            Bars(systemWindowInsetLeft, systemWindowInsetTop, systemWindowInsetRight, systemWindowInsetBottom)
        }
