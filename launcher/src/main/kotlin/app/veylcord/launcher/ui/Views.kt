package app.veylcord.launcher.ui

import android.content.Context
import android.util.TypedValue
import android.view.View
import android.widget.TextView

// Small helpers for all screens.

internal fun View.dp(value: Float): Float =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, resources.displayMetrics)

internal fun View.dp(value: Int): Int = dp(value.toFloat()).toInt()

/** The width of the screen in dp, or less with big letters, as those fill it sooner. */
internal val Context.room: Float get() = resources.configuration.run { screenWidthDp / fontScale }

/** Below this [room], words next to each other don't fit anymore. */
internal const val VERY_NARROW = 240

internal var View.isVisible: Boolean
    get() = visibility == View.VISIBLE
    set(value) {
        visibility = if (value) View.VISIBLE else View.GONE
    }

/** Shows [value], or nothing at all without one. */
internal fun TextView.show(value: CharSequence?) {
    isVisible = !value.isNullOrEmpty()
    if (value != null) change(value)
}

/** Screen readers announce every change, so this skips the ones that aren't. */
internal fun TextView.change(value: CharSequence) {
    if (text.toString() != value.toString()) text = value
}

/** A text in one of the styles from res/values/styles.xml. */
internal fun textView(context: Context, style: Int) = TextView(context, null, 0, style)
