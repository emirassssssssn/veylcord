package app.veylcord.xposed.network.engine

import java.util.EnumMap

/**
 * Which strategies get connections through on the current network, as seen by the checks and the app's own connections.
 *
 * A failure counts more than a success, so a strategy that stopped working doesn't live on its past for long.
 * Not thread-safe.
 */
internal class Ranking(private val strategies: List<Strategy>) {
    private val scores = EnumMap<Strategy, Int>(Strategy::class.java)

    /** Forgets everything, apart from what's known to have [worked] on this network before. */
    fun reset(worked: List<Strategy> = emptyList()) {
        scores.clear()
        // Earlier ones were better.
        worked.take(MAX - 1).forEachIndexed { index, strategy -> scores[strategy] = MAX - 1 - index }
    }

    /** Call when a strategy passed all checks. Whatever was before that doesn't matter anymore. */
    fun passed(strategy: Strategy) {
        scores[strategy] = minOf(maxOf(score(strategy), 0) + 2, MAX)
    }

    fun worked(strategy: Strategy) = change(strategy, +1)
    fun failed(strategy: Strategy) = change(strategy, -2)

    private fun change(strategy: Strategy, by: Int) {
        scores[strategy] = (score(strategy) + by).coerceIn(-MAX, MAX)
    }

    private fun score(strategy: Strategy) = scores[strategy] ?: 0

    /** Whether [strategy] failed so often that [other], which did better, should take its place. */
    fun prefers(other: Strategy, strategy: Strategy) = score(strategy) < 0 && score(other) > score(strategy)

    /** The ones that worked, the best first. */
    fun best(): List<Strategy> = order().filter { score(it) > 0 }

    /** What else to try when [strategy] doesn't get through. */
    fun alternativesTo(strategy: Strategy): List<Strategy> =
        order().filter { it != strategy && it != Strategy.DIRECT }.take(Strategy.FALLBACKS.size)

    /** Sorting keeps the order of those with the same score. */
    private fun order(): List<Strategy> =
        (Strategy.FALLBACKS.filter { it in strategies } + strategies).distinct().sortedByDescending(::score)

    private companion object {
        const val MAX = 4
    }
}
