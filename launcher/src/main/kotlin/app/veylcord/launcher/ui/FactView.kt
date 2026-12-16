package app.veylcord.launcher.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.util.AttributeSet
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.ImageView
import android.widget.Toast
import app.veylcord.launcher.R
import kotlin.math.max

/**
 * One piece of information: what it is, and its value at the end of the line.
 * A value that's too long for that gets lines of its own. Technical values can be copied with a touch, and the long
 * ones show a sign for that.
 */
internal class FactView(context: Context, attributes: AttributeSet?) : ViewGroup(context, attributes) {
    private val label = textView(context, R.style.Text_Body)
    private val value = textView(context, R.style.Text_Value)
    private val icon = ImageView(context)
    private val isCopyable: Boolean
    private val gap = dp(16)
    private var isStacked = false

    /** What gets copied, if that isn't the text itself. */
    private var full: String? = null

    init {
        val page = resources.getDimensionPixelSize(R.dimen.page)
        setPaddingRelative(page, dp(8), page, dp(8))
        minimumHeight = resources.getDimensionPixelSize(R.dimen.fact)
        val values = context.obtainStyledAttributes(attributes, R.styleable.FactView)
        label.text = values.getString(R.styleable.FactView_title)
        isCopyable = values.getBoolean(R.styleable.FactView_copyable, false)
        values.recycle()
        icon.setImageResource(R.drawable.ic_copy)
        icon.setColorFilter(context.getColor(R.color.text_faint))
        addView(label)
        addView(value)
        if (isCopyable) {
            addView(icon)
            setBackgroundResource(R.drawable.press)
            setOnClickListener { context.copy(label.text, full ?: value.text) }
        }
    }

    /** Hides the whole line if there's nothing to say. */
    fun show(text: CharSequence?, full: String? = null) {
        isVisible = !text.isNullOrEmpty()
        this.full = full
        if (text != null && value.text.toString() != text.toString()) value.text = text
    }

    fun paint(color: Int) = value.setTextColor(context.getColor(color))

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val width = MeasureSpec.getSize(widthSpec)
        val inner = width - paddingLeft - paddingRight
        val unbound = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
        label.measure(unbound, unbound)
        value.measure(unbound, unbound)
        isStacked = label.measuredWidth + gap + value.measuredWidth > inner
        if (isStacked) {
            val most = MeasureSpec.makeMeasureSpec(if (isCopyable) inner - dp(ICON) - gap else inner, MeasureSpec.AT_MOST)
            label.measure(most, unbound)
            value.measure(most, unbound)
        }
        if (isCopyable) {
            val size = MeasureSpec.makeMeasureSpec(if (isStacked) dp(ICON) else 0, MeasureSpec.EXACTLY)
            icon.measure(size, size)
        }
        val content = if (isStacked) label.measuredHeight + dp(2) + value.measuredHeight
        else max(label.measuredHeight, value.measuredHeight)
        setMeasuredDimension(width, max(minimumHeight, content + paddingTop + paddingBottom))
    }

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        fun place(view: View, start: Int, y: Int) {
            val x = if (layoutDirection == LAYOUT_DIRECTION_RTL) width - start - view.measuredWidth else start
            view.layout(x, y, x + view.measuredWidth, y + view.measuredHeight)
        }
        fun middle(view: View) = (height - view.measuredHeight) / 2
        val end = width - paddingEnd
        if (isCopyable) place(icon, end - icon.measuredWidth, middle(icon))
        if (isStacked) {
            val y = (height - label.measuredHeight - dp(2) - value.measuredHeight) / 2
            place(label, paddingStart, y)
            place(value, paddingStart, y + label.measuredHeight + dp(2))
        } else {
            place(label, paddingStart, middle(label))
            place(value, end - value.measuredWidth, middle(value))
        }
    }

    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        if (!isCopyable) return
        val copy = context.getString(android.R.string.copy)
        info.addAction(AccessibilityNodeInfo.AccessibilityAction(AccessibilityNodeInfo.ACTION_CLICK, copy))
    }

    private companion object {
        const val ICON = 18
    }
}

internal fun Context.copy(label: CharSequence, text: CharSequence) {
    getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(label, text))
    // Android 13 and above say so on their own.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        Toast.makeText(this, R.string.copied, Toast.LENGTH_SHORT).show()
    }
}
