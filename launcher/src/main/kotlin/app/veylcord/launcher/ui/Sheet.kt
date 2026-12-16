package app.veylcord.launcher.ui

import android.app.Dialog
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import app.veylcord.launcher.R

/**
 * A question or a choice at the bottom of the screen, for everything that interrupts the user.
 * It goes away with a touch outside of it, with the back gesture, or with one of its buttons.
 */
internal class Sheet(private val context: Context, val title: Int, private val body: CharSequence? = null) {
    enum class Style(val resource: Int) {
        PRIMARY(R.style.Button_Primary),
        PLAIN(R.style.Button),
        DANGER(R.style.Button_Danger),
    }

    private class Action(val text: Int, val style: Style, val run: () -> Unit)

    private class Choice(val text: String, val isChosen: Boolean, val run: () -> Unit)

    private val actions = mutableListOf<Action>()
    private val choices = mutableListOf<Choice>()

    /** Adds a button, the most important one first. */
    fun action(text: Int, style: Style = Style.PLAIN, run: () -> Unit = {}) =
        apply { actions += Action(text, style, run) }

    fun choice(text: String, isChosen: Boolean, run: () -> Unit) = apply { choices += Choice(text, isChosen, run) }

    /** Everything that's on the screen, with the empty space above it. */
    fun create(close: () -> Unit): View {
        val column = Column(context, null)
        val page = column.resources.getDimensionPixelSize(R.dimen.page)
        val bottom = column.dp(20)
        column.setBackgroundResource(R.drawable.sheet)
        column.setPadding(0, column.dp(24), 0, bottom)
        // Touches between the buttons don't close it.
        column.isClickable = true

        fun add(view: View, top: Int) =
            column.addView(view, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = column.dp(top) })

        fun text(style: Int, value: CharSequence) = textView(context, style).apply {
            setPaddingRelative(page, 0, page, 0)
            text = value
        }
        add(text(R.style.Text_Title, context.getString(title)), top = 0)
        body?.let { add(text(R.style.Text_Body, it), top = 8) }
        choices.forEachIndexed { index, choice -> add(row(choice, page, close), top = if (index == 0) 12 else 0) }
        if (actions.isNotEmpty()) {
            val bar = ButtonBar(context, null)
            bar.setPadding(page, 0, page, 0)
            for (action in actions) bar.addView(button(action, close))
            add(bar, top = 24)
        }

        val scroll = ScrollView(context)
        scroll.addView(column, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER_HORIZONTAL))
        val root = FrameLayout(context)
        root.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        root.setOnClickListener { close() }
        root.addView(scroll, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
        root.setOnApplyWindowInsetsListener { _, insets ->
            val bars = insets.bars
            root.setPadding(bars.left, bars.top, bars.right, 0)
            column.setPadding(0, column.paddingTop, 0, bottom + bars.bottom)
            insets
        }
        return root
    }

    private fun button(action: Action, close: () -> Unit) = Button(context, null, 0, action.style.resource).apply {
        setText(action.text)
        setOnClickListener {
            close()
            action.run()
        }
    }

    private fun row(choice: Choice, page: Int, close: () -> Unit) = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(56)
        setPaddingRelative(page, dp(8), page, dp(8))
        setBackgroundResource(R.drawable.press)
        val text = textView(context, R.style.Text_Row)
        text.text = choice.text
        addView(text, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        if (choice.isChosen) {
            text.setTextColor(context.getColor(R.color.lavender))
            val check = ImageView(context)
            check.setImageResource(R.drawable.ic_check)
            check.setColorFilter(context.getColor(R.color.lavender))
            addView(check, LinearLayout.LayoutParams(dp(20), dp(20)).apply { marginStart = dp(16) })
        }
        isSelected = choice.isChosen
        setOnClickListener {
            close()
            if (!choice.isChosen) choice.run()
        }
    }
}

/** The window around a [sheet]. */
internal class SheetDialog(context: Context, private val sheet: Sheet) : Dialog(context, R.style.Theme_Veylcord_Sheet) {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val window = window!!
        window.setLayout(MATCH_PARENT, MATCH_PARENT)
        window.drawBehindBars()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            }
        }
        // For screen readers, as the window has no title of its own to see.
        setTitle(sheet.title)
        setContentView(sheet.create(::dismiss))
    }
}
