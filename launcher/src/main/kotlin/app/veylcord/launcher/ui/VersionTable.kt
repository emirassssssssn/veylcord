package app.veylcord.launcher.ui

import android.content.Context
import android.util.AttributeSet
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import app.veylcord.launcher.R

/** What is on the phone next to what there is, for each part that has a version of its own. */
internal class VersionTable(context: Context, attributes: AttributeSet?) : LinearLayout(context, attributes) {
    data class Entry(val name: Int, val installed: String?, val newest: String?, val isNewer: Boolean)

    private var shown = emptyList<Entry>()

    init {
        orientation = VERTICAL
    }

    fun show(entries: List<Entry>) {
        if (entries == shown) return
        shown = entries
        removeAllViews()
        addView(
            row(
                textView(context, R.style.Text_Meta),
                textView(context, R.style.Text_Meta).apply { setText(R.string.installed_version) },
                textView(context, R.style.Text_Meta).apply { setText(R.string.newest_version) },
                height = 32,
            ),
        )
        for (entry in entries) {
            addView(View(context), LayoutParams(LayoutParams.MATCH_PARENT, dp(1)))
            getChildAt(childCount - 1).setBackgroundColor(context.getColor(R.color.line))
            val name = textView(context, R.style.Text_Row).apply { setText(entry.name) }
            val row = row(name, version(entry.installed), version(entry.newest, entry.isNewer), height = 52)
            row.contentDescription = describe(entry)
            row.isFocusable = true
            addView(row)
        }
    }

    private fun describe(entry: Entry): String {
        val none = context.getString(R.string.version_none)
        return context.getString(
            if (entry.isNewer) R.string.version_newer_description else R.string.version_description,
            context.getString(entry.name),
            entry.installed ?: none,
            entry.newest ?: none,
        )
    }

    private fun version(version: String?, isNewer: Boolean = false) = textView(context, R.style.Text_Value).apply {
        text = version ?: "–"
        setTextColor(
            context.getColor(
                when {
                    isNewer -> R.color.lavender
                    version == null -> R.color.text_faint
                    else -> R.color.text
                },
            ),
        )
    }

    private fun row(name: TextView, installed: TextView, newest: TextView, height: Int): View {
        val row = LinearLayout(context)
        row.gravity = Gravity.CENTER_VERTICAL
        row.minimumHeight = dp(height)
        row.setPadding(0, dp(6), 0, dp(6))
        val versions = if (context.room < VERY_NARROW) LinearLayout(context) else row
        if (versions === row) {
            row.addView(name, LayoutParams(0, LayoutParams.WRAP_CONTENT, 0.9f))
        } else {
            // The name gets a line of its own.
            row.orientation = VERTICAL
            if (name.text.isNotEmpty()) row.addView(name)
            row.addView(versions, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        }
        for (view in listOf(installed, newest)) {
            view.gravity = Gravity.END
            versions.addView(view, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(8) })
        }
        return row
    }
}
