package app.veylcord.launcher

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.widget.TextView
import android.widget.Toast

// What both screens need.

internal const val SUPPORT_SERVER = "https://discord.gg/D6HCcNKWEB"

internal val Activity.model get() = (application as LauncherApp).model

internal fun Activity.open(url: String) = open(Intent(Intent.ACTION_VIEW, Uri.parse(url)), url)

/** Shows [otherwise] if no app can open [intent]. */
internal fun Activity.open(intent: Intent, otherwise: String) {
    try {
        startActivity(intent)
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(this, otherwise, Toast.LENGTH_LONG).show()
    }
}

internal fun Activity.onClick(id: Int, action: () -> Unit) =
    findViewById<View>(id).setOnClickListener { action() }

internal fun Activity.text(id: Int, value: String) {
    val view = findViewById<TextView>(id)
    // Screen readers announce every change, so skip the ones that aren't.
    if (view.text.toString() != value) view.text = value
}

internal fun Activity.show(id: Int, visible: Boolean) {
    findViewById<View>(id).visibility = if (visible) View.VISIBLE else View.GONE
}

internal fun Activity.enable(id: Int, enabled: Boolean) {
    findViewById<View>(id).isEnabled = enabled
}

/** Keeps the content of [R.id.root] out of the system bars. */
internal fun Activity.fitSystemBars() {
    findViewById<View>(R.id.root).setOnApplyWindowInsetsListener { view, insets ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
        } else {
            @Suppress("DEPRECATION")
            view.setPadding(
                insets.systemWindowInsetLeft,
                insets.systemWindowInsetTop,
                insets.systemWindowInsetRight,
                insets.systemWindowInsetBottom,
            )
        }
        insets
    }
}
