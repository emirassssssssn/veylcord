package app.veylcord.launcher.ui

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.util.AttributeSet
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.ProgressBar
import app.veylcord.launcher.R

/** A thin line for how far something is. Without a number, a piece of it moves along for as long as the work goes on. */
internal class ProgressLine(context: Context, attributes: AttributeSet?) : View(context, attributes) {
    private val track = context.getColor(R.color.graphite)
    private val color = context.getColor(R.color.lavender)
    private val still = context.getColor(R.color.lavender_deep)
    private val paint = Paint()

    private var target: Float? = 0f
    private var shown = 0f
    private var animator: ValueAnimator? = null

    /** An animation that nobody can see would only cost power. */
    private var isSeen = false

    /** Shows [fraction] from 0 to 1, or that something goes on if it's null. */
    fun show(fraction: Float?) {
        if (fraction == target && (fraction != null || animator != null)) return
        val before = target
        target = fraction
        animate(from = if (before == null) 0f else shown)
    }

    private fun animate(from: Float) {
        animator?.cancel()
        animator = null
        val target = target
        if (!isSeen || !Motion.isOn) {
            shown = target ?: 0f
            invalidate()
            return
        }
        animator = ValueAnimator.ofFloat(if (target == null) 0f else from, target ?: 1f).apply {
            duration = if (target == null) Motion.ROUND else Motion.PROGRESS
            interpolator = Motion.standard
            if (target == null) repeatCount = ValueAnimator.INFINITE
            addUpdateListener {
                shown = it.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    override fun onVisibilityAggregated(isVisible: Boolean) {
        super.onVisibilityAggregated(isVisible)
        if (isVisible == isSeen) return
        isSeen = isVisible
        if (target == null || !isVisible) animate(0f)
    }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        setMeasuredDimension(getDefaultSize(0, widthSpec), resolveSize(dp(THICKNESS), heightSpec))
    }

    override fun onDraw(canvas: Canvas) {
        val height = height.toFloat()
        val width = width.toFloat()
        paint.color = track
        canvas.drawRect(0f, 0f, width, height, paint)
        // Without animations, a piece that stands still would look like a number. All of it in a darker color doesn't.
        paint.color = if (target == null && animator == null) still else color
        val (start, end) = when {
            target != null -> 0f to shown
            animator == null -> 0f to 1f
            else -> shown * (1 + PIECE) - PIECE to shown * (1 + PIECE)
        }
        if (layoutDirection == LAYOUT_DIRECTION_RTL) canvas.drawRect(width * (1 - end), 0f, width * (1 - start), height, paint)
        else canvas.drawRect(width * start, 0f, width * end, height, paint)
    }

    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        info.className = ProgressBar::class.java.name
        val target = target ?: return
        info.rangeInfo =
            AccessibilityNodeInfo.RangeInfo.obtain(AccessibilityNodeInfo.RangeInfo.RANGE_TYPE_PERCENT, 0f, 100f, target * 100)
    }

    private companion object {
        const val THICKNESS = 3

        /** How much of the line moves. */
        const val PIECE = 0.3f
    }
}
