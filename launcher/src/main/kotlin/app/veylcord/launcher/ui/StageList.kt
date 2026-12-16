package app.veylcord.launcher.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import app.veylcord.launcher.R
import app.veylcord.launcher.Run
import app.veylcord.launcher.Stage
import app.veylcord.launcher.StageProgress

/** The parts of an installation below each other, with how far each of them is. */
internal class StageList(context: Context, attributes: AttributeSet?) : LinearLayout(context, attributes) {
    init {
        orientation = VERTICAL
    }

    fun show(run: Run) {
        val stages = run.kind.stages
        while (childCount > stages.size) removeViewAt(childCount - 1)
        while (childCount < stages.size) addView(StageRow(context))
        stages.forEachIndexed { index, stage ->
            val next = stages.getOrNull(index + 1)?.let(run::progressOf)
            (getChildAt(index) as StageRow).show(stage, run.progressOf(stage), isFirst = index == 0, next)
        }
    }
}

private class StageRow(context: Context) : LinearLayout(context) {
    private val title = textView(context, R.style.Text_Body)
    private val note = textView(context, R.style.Text_Meta)
    private val node = StageNode(context)

    init {
        gravity = Gravity.CENTER_VERTICAL
        isFocusable = true
        minimumHeight = resources.getDimensionPixelSize(R.dimen.stage)
        addView(node, LayoutParams(dp(20), LayoutParams.MATCH_PARENT))
        val texts = LinearLayout(context)
        texts.gravity = Gravity.CENTER_VERTICAL
        if (context.room < VERY_NARROW) {
            texts.orientation = VERTICAL
            texts.addView(title)
            texts.addView(note)
        } else {
            texts.addView(title, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(12) })
            texts.addView(note)
        }
        addView(texts, LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(12) })
    }

    fun show(stage: Stage, progress: StageProgress, isFirst: Boolean, next: StageProgress?) {
        title.show(context.getString(stage.title))
        title.setTextColor(
            context.getColor(
                when (progress) {
                    StageProgress.CURRENT, StageProgress.STOPPED, StageProgress.FAILED -> R.color.text
                    StageProgress.DONE -> R.color.text_dim
                    StageProgress.SKIPPED, StageProgress.PENDING -> R.color.text_faint
                },
            ),
        )
        val text = when (progress) {
            StageProgress.SKIPPED -> R.string.stage_skipped
            StageProgress.STOPPED -> R.string.stage_stopped
            StageProgress.FAILED -> R.string.stage_failed
            else -> null
        }
        note.show(text?.let(context::getString))
        note.setTextColor(context.getColor(if (progress == StageProgress.FAILED) R.color.bad else R.color.text_faint))
        node.show(progress, isFirst, next)

        val state = when (progress) {
            StageProgress.DONE -> R.string.stage_done
            StageProgress.CURRENT -> R.string.stage_current
            StageProgress.PENDING -> R.string.stage_pending
            else -> text!!
        }
        val description = "${context.getString(stage.title)}, ${context.getString(state)}"
        if (contentDescription != description) contentDescription = description
    }
}

/** The point of a stage, and the line to the ones around it. */
private class StageNode(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = dp(1.6f) }
    private val sign = Path()
    private var progress = StageProgress.PENDING
    private var isFirst = true
    private var next: StageProgress? = null

    fun show(progress: StageProgress, isFirst: Boolean, next: StageProgress?) {
        this.progress = progress
        this.isFirst = isFirst
        this.next = next
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val x = width / 2f
        val y = height / 2f
        val space = dp(9f)
        paint.style = Paint.Style.STROKE
        paint.color = context.getColor(R.color.line)
        if (!isFirst) canvas.drawLine(x, 0f, x, y - space, paint)
        if (next != null) canvas.drawLine(x, y + space, x, height.toFloat(), paint)

        when (progress) {
            StageProgress.PENDING -> dot(canvas, x, y, R.color.graphite)
            StageProgress.CURRENT -> {
                dot(canvas, x, y, R.color.lavender)
                paint.style = Paint.Style.STROKE
                paint.color = context.getColor(R.color.lavender_deep)
                canvas.drawCircle(x, y, dp(6.2f), paint)
            }

            StageProgress.DONE -> check(canvas, x, y)
            StageProgress.SKIPPED -> dash(canvas, x, y, R.color.text_faint)
            StageProgress.STOPPED -> dash(canvas, x, y, R.color.warning)
            StageProgress.FAILED -> cross(canvas, x, y)
        }
    }

    private fun dot(canvas: Canvas, x: Float, y: Float, color: Int) {
        paint.style = Paint.Style.FILL
        paint.color = context.getColor(color)
        canvas.drawCircle(x, y, dp(3.5f), paint)
    }

    private fun check(canvas: Canvas, x: Float, y: Float) {
        paint.color = context.getColor(R.color.good)
        sign.rewind()
        sign.moveTo(x - dp(4.6f), y + dp(0.2f))
        sign.lineTo(x - dp(1.4f), y + dp(3.4f))
        sign.lineTo(x + dp(4.6f), y - dp(3.6f))
        canvas.drawPath(sign, paint)
    }

    private fun dash(canvas: Canvas, x: Float, y: Float, color: Int) {
        paint.color = context.getColor(color)
        canvas.drawLine(x - dp(4f), y, x + dp(4f), y, paint)
    }

    private fun cross(canvas: Canvas, x: Float, y: Float) {
        paint.color = context.getColor(R.color.bad)
        val arm = dp(3.8f)
        canvas.drawLine(x - arm, y - arm, x + arm, y + arm, paint)
        canvas.drawLine(x + arm, y - arm, x - arm, y + arm, paint)
    }
}
