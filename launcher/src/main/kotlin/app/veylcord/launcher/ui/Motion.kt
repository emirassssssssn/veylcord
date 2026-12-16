package app.veylcord.launcher.ui

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator

/** How things move: short, without bouncing, and only to show what changed. */
internal object Motion {
    private const val MEDIUM = 240L

    /** Between two updates of a progress, so it looks like one movement. */
    const val PROGRESS = 320L

    /** One round of something that goes on for as long as the work takes. */
    const val ROUND = 1_600L

    val standard = PathInterpolator(0.2f, 0f, 0f, 1f)

    /** Whether the user left animations on in Android's settings. Without them, everything just changes. */
    val isOn: Boolean get() = ValueAnimator.areAnimatorsEnabled()

    /** Opens or closes [view], which has to be as wide as its parent. */
    fun expand(view: View, isOpen: Boolean, animate: Boolean = true) {
        (view.getTag(view.id) as? Animator)?.cancel()
        if (!animate || !isOn || !view.isLaidOut && !isOpen) {
            view.layoutParams = view.layoutParams.apply { height = ViewGroup.LayoutParams.WRAP_CONTENT }
            view.visibility = if (isOpen) View.VISIBLE else View.GONE
            view.alpha = 1f
            return
        }
        val start = if (view.visibility == View.VISIBLE) view.height else 0
        view.visibility = View.VISIBLE
        val width = (view.parent as View).width
        view.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED),
        )
        val full = view.measuredHeight
        val end = if (isOpen) full else 0
        val animator = ValueAnimator.ofInt(start, end).setDuration(MEDIUM)
        animator.interpolator = standard
        animator.addUpdateListener {
            val height = it.animatedValue as Int
            // A height of 0 would mean something else to some layouts.
            view.layoutParams = view.layoutParams.apply { this.height = height.coerceAtLeast(1) }
            view.alpha = if (full == 0) 1f else height.toFloat() / full
        }
        animator.addListener(
            object : AnimatorListenerAdapter() {
                private var isCanceled = false

                override fun onAnimationCancel(animation: Animator) {
                    isCanceled = true
                }

                override fun onAnimationEnd(animation: Animator) {
                    view.setTag(view.id, null)
                    if (!isCanceled) expand(view, isOpen, animate = false)
                }
            },
        )
        view.setTag(view.id, animator)
        animator.start()
    }

    /** Turns [view] by [degrees], as for an arrow that points to what is open. */
    fun turn(view: View, degrees: Float, animate: Boolean = true) {
        if (animate && isOn) view.animate().rotation(degrees).setDuration(MEDIUM).setInterpolator(standard)
        else view.rotation = degrees
    }
}
