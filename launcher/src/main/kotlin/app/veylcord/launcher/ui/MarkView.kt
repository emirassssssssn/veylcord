package app.veylcord.launcher.ui

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View
import app.veylcord.launcher.R
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/**
 * Veylcord's mark, which also shows how far an installation is: each of its four blades fills up on its own,
 * from the tip that they share. The shapes are those of assets/Veylcord_ikon2x.png.
 */
internal class MarkView(context: Context, attributes: AttributeSet?) : View(context, attributes) {
    private val colors = intArrayOf(
        context.getColor(R.color.blade_1),
        context.getColor(R.color.blade_2),
        context.getColor(R.color.blade_3),
        context.getColor(R.color.blade_4),
    )
    private val empty = context.getColor(R.color.graphite)
    private val waiting = context.getColor(R.color.text_faint)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    /** Goes a little over the edges, so the background doesn't shine through between two full blades. */
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL_AND_STROKE
        strokeWidth = 1f
    }
    private val blades = List(BLADES) { Path() }
    private val front = Path()
    private val filled = Path()
    private var scale = 1f

    /** What is on the screen, on its way to [targets]. */
    private val fills = FloatArray(BLADES)
    private var targets: List<Float?> = List(BLADES) { 0f }
    private var filling: ValueAnimator? = null

    /** For blades whose progress isn't known. */
    private var breathing: ValueAnimator? = null

    /** As in [ProgressLine]. */
    private var isSeen = false

    init {
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    /** Shows how full each blade is, from 0 to 1. Null is for one that is in progress, without a number. */
    fun show(blades: List<Float?>, animate: Boolean = true) {
        if (blades == targets) return
        targets = blades
        filling?.cancel()
        val from = fills.copyOf()
        val to = FloatArray(BLADES) { blades[it] ?: 0f }
        if (animate && Motion.isOn && isSeen && isLaidOut) {
            filling = ValueAnimator.ofFloat(0f, 1f).setDuration(Motion.PROGRESS).apply {
                interpolator = Motion.standard
                addUpdateListener {
                    val step = it.animatedValue as Float
                    for (index in fills.indices) fills[index] = from[index] + (to[index] - from[index]) * step
                    invalidate()
                }
                start()
            }
        } else {
            to.copyInto(fills)
            invalidate()
        }
        breathe()
    }

    private fun breathe() {
        val isNeeded = null in targets && isSeen && Motion.isOn
        if (!isNeeded) {
            breathing?.cancel()
            breathing = null
        } else if (breathing == null) {
            breathing = ValueAnimator.ofFloat(0f, 1f).setDuration(Motion.ROUND).apply {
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
        if (!isVisible) filling?.end()
        breathe()
    }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val height = getDefaultSize(0, heightSpec)
        setMeasuredDimension(resolveSize((height * WIDTH / HEIGHT).toInt(), widthSpec), height)
    }

    override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
        scale = min(width / WIDTH, height / HEIGHT)
        for ((index, blade) in blades.withIndex()) {
            val p = FloatArray(POINTS) { SHAPES[index][it] * scale }
            blade.rewind()
            blade.moveTo(p[0], p[1])
            blade.cubicTo(p[2], p[3], p[4], p[5], p[6], p[7])
            blade.cubicTo(p[8], p[9], p[10], p[11], p[12], p[13])
            blade.close()
        }
    }

    override fun onDraw(canvas: Canvas) {
        for ((index, blade) in blades.withIndex()) {
            paint.color = if (targets[index] == null) breath() else empty
            canvas.drawPath(blade, paint)
            val fill = fills[index]
            if (fill <= 0f) continue
            fillPaint.color = colors[index]
            if (fill >= 1f) {
                canvas.drawPath(blade, fillPaint)
                continue
            }
            front.rewind()
            front.addCircle(TIP_X * scale, HEIGHT * scale, LENGTH * scale * fill, Path.Direction.CW)
            if (filled.op(blade, front, Path.Op.INTERSECT)) canvas.drawPath(filled, fillPaint)
        }
    }

    /** Between the color of an empty blade and a slightly lighter one. */
    private fun breath(): Int {
        val time = breathing?.animatedValue as? Float ?: 0.5f
        val share = abs(sin(time * Math.PI)).toFloat() * 0.55f
        fun mix(from: Int, to: Int) = (from + (to - from) * share).toInt()
        return Color.rgb(
            mix(Color.red(empty), Color.red(waiting)),
            mix(Color.green(empty), Color.green(waiting)),
            mix(Color.blue(empty), Color.blue(waiting)),
        )
    }

    companion object {
        /** The whole mark, for an installed Veylcord. */
        val FULL = listOf<Float?>(1f, 1f, 1f, 1f)
        val EMPTY = listOf<Float?>(0f, 0f, 0f, 0f)

        /** The left edge of each blade from the top to the tip, and then the right edge back to the top. */
        private val SHAPES = listOf(
            floatArrayOf(0f, 0f, .6f, 139.3f, 34.3f, 488.7f, 401f, 670.5f, 206.7f, 476.2f, 154.5f, 204.5f, 149.5f, 48.5f),
            floatArrayOf(149.5f, 48.5f, 154.5f, 204.5f, 206.7f, 476.2f, 401f, 670.5f, 303.8f, 463.4f, 281f, 173.2f, 278.5f, 0f),
            floatArrayOf(278.5f, 0f, 281f, 173.2f, 303.8f, 463.4f, 401f, 670.5f, 377.7f, 420f, 378.7f, 261.3f, 380f, 48.5f),
            floatArrayOf(568.5f, 0f, 565.3f, 171.2f, 547.9f, 466.4f, 401f, 670.5f, 768.3f, 486.2f, 799.2f, 141.8f, 802f, 0f),
        )
        private const val POINTS = 14
        private const val BLADES = 4
        private const val WIDTH = 802f
        private const val HEIGHT = 670.5f
        private const val TIP_X = 401f

        /** From the tip to the farthest corner. */
        private val LENGTH = hypot(TIP_X, HEIGHT)
    }
}
