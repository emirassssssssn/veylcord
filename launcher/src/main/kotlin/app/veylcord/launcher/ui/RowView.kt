package app.veylcord.launcher.ui

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.AttributeSet
import android.view.Gravity
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Switch
import android.widget.TextView
import app.veylcord.launcher.R

/** Something to press, from edge to edge: a title, what it means, and at the end what kind of thing it is. */
internal class RowView(context: Context, attributes: AttributeSet?) : LinearLayout(context, attributes) {
    private val titleView = textView(context, R.style.Text_Row)
    private val body = textView(context, R.style.Text_Meta)
    private var toggle: SwitchView? = null

    init {
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = resources.getDimensionPixelSize(R.dimen.row)
        val page = resources.getDimensionPixelSize(R.dimen.page)
        setPaddingRelative(page, dp(12), page, dp(12))
        setBackgroundResource(R.drawable.press)

        val texts = LinearLayout(context).apply { orientation = VERTICAL }
        texts.addView(titleView)
        texts.addView(body, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply { topMargin = dp(2) })
        addView(texts, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))

        val values = context.obtainStyledAttributes(attributes, R.styleable.RowView)
        titleView.text = values.getString(R.styleable.RowView_title)
        body.show(values.getString(R.styleable.RowView_body))
        when (values.getInt(R.styleable.RowView_trailing, NONE)) {
            NEXT -> addIcon(R.drawable.ic_next, inset = 7)
            EXTERNAL -> markExternal()
            TOGGLE -> toggle = SwitchView(context).also { addView(it, trailing()) }
        }
        values.recycle()
    }

    private fun trailing() =
        LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply { marginStart = dp(16) }

    /** [inset] is the empty space at the end of the icon, which goes over the edge, so the icon is in line with it. */
    private fun addIcon(icon: Int, inset: Int) {
        val view = ImageView(context)
        view.setImageResource(icon)
        view.setColorFilter(context.getColor(R.color.text_faint))
        clipToPadding = false
        addView(view, LayoutParams(dp(20), dp(20)).apply {
            marginStart = dp(16)
            marginEnd = -dp(inset)
        })
    }

    /** For rows that open another app. */
    fun markExternal() = addIcon(R.drawable.ic_external, inset = 4)

    var title: CharSequence
        get() = titleView.text
        set(value) {
            titleView.text = value
        }

    fun show(body: CharSequence?) = this.body.show(body)

    fun paint(color: Int) = titleView.setTextColor(context.getColor(color))

    /** Only for rows that turn something on and off. */
    var isOn: Boolean
        get() = toggle!!.isOn
        set(value) {
            toggle!!.isOn = value
        }

    override fun setEnabled(enabled: Boolean) {
        super.setEnabled(enabled)
        for (index in 0 until childCount) getChildAt(index).alpha = if (enabled) 1f else DISABLED
    }

    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        val toggle = toggle ?: return
        info.className = Switch::class.java.name
        info.isCheckable = true
        @Suppress("DEPRECATION")
        info.isChecked = toggle.isOn
    }

    private companion object {
        const val NONE = 0
        const val NEXT = 1
        const val EXTERNAL = 2
        const val TOGGLE = 3
        const val DISABLED = 0.38f
    }
}

/** Shows whether something is on. The row around it takes the touches. */
internal class SwitchView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val track = context.getColor(R.color.graphite)
    private val trackOn = context.getColor(R.color.lavender)
    private val thumb = context.getColor(R.color.text_dim)
    private val thumbOn = context.getColor(R.color.on_lavender)
    private var position = 0f
    private var animator: ValueAnimator? = null

    var isOn = false
        set(value) {
            if (value == field) return
            field = value
            animator?.cancel()
            val end = if (value) 1f else 0f
            if (!isLaidOut || !Motion.isOn) {
                position = end
                return invalidate()
            }
            animator = ValueAnimator.ofFloat(position, end).setDuration(160).apply {
                interpolator = Motion.standard
                addUpdateListener {
                    position = it.animatedValue as Float
                    invalidate()
                }
                start()
            }
        }

    init {
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) = setMeasuredDimension(dp(42), dp(24))

    override fun onDraw(canvas: Canvas) {
        val radius = height / 2f
        paint.color = mix(track, trackOn)
        canvas.drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), radius, radius, paint)
        paint.color = mix(thumb, thumbOn)
        val place = if (layoutDirection == LAYOUT_DIRECTION_RTL) 1 - position else position
        canvas.drawCircle(radius + (width - 2 * radius) * place, radius, radius - dp(4f), paint)
    }

    private fun mix(from: Int, to: Int): Int {
        fun part(of: (Int) -> Int) = (of(from) + (of(to) - of(from)) * position).toInt()
        return Color.rgb(part(Color::red), part(Color::green), part(Color::blue))
    }
}

/** The title and the arrow of something that opens below. */
internal class ExpandRow(context: Context, attributes: AttributeSet?) : LinearLayout(context, attributes) {
    private val arrow = ImageView(context)
    private lateinit var content: View

    var isOpen = false
        private set

    init {
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = resources.getDimensionPixelSize(R.dimen.touch)
        val page = resources.getDimensionPixelSize(R.dimen.page)
        setPaddingRelative(page, dp(8), page, dp(8))
        setBackgroundResource(R.drawable.press)
        val values = context.obtainStyledAttributes(attributes, R.styleable.RowView)
        val title: TextView = textView(context, R.style.Text_Section)
        title.text = values.getString(R.styleable.RowView_title)
        values.recycle()
        addView(title, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
        arrow.setImageResource(R.drawable.ic_expand)
        arrow.setColorFilter(context.getColor(R.color.text_faint))
        clipToPadding = false
        addView(arrow, LayoutParams(dp(20), dp(20)).apply { marginEnd = -dp(4) })
    }

    /** Opens and closes [content] from now on. [onChange] gets whether the user opened it. */
    fun control(content: View, isOpen: Boolean, onChange: (Boolean) -> Unit) {
        this.content = content
        show(isOpen, animate = false)
        setOnClickListener {
            show(!this.isOpen, animate = true)
            onChange(this.isOpen)
        }
    }

    private fun show(isOpen: Boolean, animate: Boolean) {
        this.isOpen = isOpen
        Motion.expand(content, isOpen, animate)
        Motion.turn(arrow, if (isOpen) 180f else 0f, animate)
    }

    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        info.addAction(
            if (isOpen) AccessibilityNodeInfo.AccessibilityAction.ACTION_COLLAPSE
            else AccessibilityNodeInfo.AccessibilityAction.ACTION_EXPAND,
        )
    }

    override fun performAccessibilityAction(action: Int, arguments: android.os.Bundle?): Boolean {
        val wanted = when (action) {
            AccessibilityNodeInfo.ACTION_EXPAND -> true
            AccessibilityNodeInfo.ACTION_COLLAPSE -> false
            else -> return super.performAccessibilityAction(action, arguments)
        }
        return if (wanted == isOpen) false else performClick()
    }
}
