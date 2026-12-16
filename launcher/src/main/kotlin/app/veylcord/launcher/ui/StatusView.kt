package app.veylcord.launcher.ui

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.util.AttributeSet
import android.widget.TextView
import app.veylcord.launcher.R
import kotlin.math.abs
import kotlin.math.sin

/** What a color stands for. */
internal enum class Tone(val color: Int) {
    QUIET(R.color.text_faint),
    ACCENT(R.color.lavender),
    GOOD(R.color.good),
    WARNING(R.color.warning),
    BAD(R.color.bad),
    INFO(R.color.info),
}

/** A line of text with a dot, for the state of something. The dot fades in and out while something goes on. */
internal class StatusView(context: Context, attributes: AttributeSet?) : TextView(context, attributes, 0, R.style.Text_Meta) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val radius = dp(3.5f)
    private val space = dp(16)
    private var isWorking = false
    private var animator: ValueAnimator? = null

    /** As in [ProgressLine]. */
    private var isSeen = false

    init {
        setPaddingRelative(paddingStart + space, paddingTop, paddingEnd, paddingBottom)
        paint.color = context.getColor(Tone.QUIET.color)
    }

    fun show(value: CharSequence, tone: Tone, isWorking: Boolean = false) {
        show(value)
        paint.color = context.getColor(tone.color)
        this.isWorking = isWorking
        animateDot()
        invalidate()
    }

    private fun animateDot() {
        if (!isWorking || !isSeen || !Motion.isOn) {
            animator?.cancel()
            animator = null
        } else if (animator == null) {
            animator = ValueAnimator.ofFloat(0f, 1f).setDuration(Motion.ROUND).apply {
                interpolator = null
                repeatCount = ValueAnimator.INFINITE
                addUpdateListener { invalidate() }
                start()
            }
        }
    }

    override fun onVisibilityAggregated(isVisible: Boolean) {
        super.onVisibilityAggregated(isVisible)
        isSeen = isVisible
        animateDot()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val layout = layout ?: return
        val time = animator?.animatedValue as? Float
        paint.alpha = if (time == null) 255 else 90 + (165 * abs(sin(time * Math.PI))).toInt()
        val middle = (layout.getLineTop(0) + layout.getLineBottom(0)) / 2f + totalPaddingTop
        val start = paddingStart - space + radius
        canvas.drawCircle(if (layoutDirection == LAYOUT_DIRECTION_RTL) width - start else start, middle, radius, paint)
    }
}
