package app.veylcord.xposed.network.engine

import java.util.concurrent.ExecutorService
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.SynchronousQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** Threads for blocking network calls. They end shortly after they run out of work. */
internal class Workers : AutoCloseable {
    private val pool: ExecutorService = ThreadPoolExecutor(
        0, Int.MAX_VALUE, 10, TimeUnit.SECONDS, SynchronousQueue(),
    ) { Thread(it, "veylcord-net-worker").apply { isDaemon = true } }

    fun <T> submit(task: () -> T) = pool.submit(task)!!

    /**
     * Runs [attempt] for every candidate and returns the first result, then cancels the others.
     *
     * A candidate starts when the one before it failed or took longer than its [staggerMs], so earlier ones are preferred
     * and later ones often never start.
     *
     * @param discard Called with results that came too late, so that what's open in them can be closed.
     * @throws ConnectionException the last failure, if every attempt failed.
     */
    fun <C, T> race(
        candidates: List<C>,
        staggerMs: (candidate: C) -> Long,
        cancellation: Cancellation,
        discard: (result: T) -> Unit = {},
        attempt: (candidate: C, cancellation: Cancellation) -> T,
    ): T {
        val results = LinkedBlockingQueue<Result<T>>()
        var over = false

        fun finish(result: Result<T>) {
            val late = synchronized(results) { over.also { if (!it) results += result } }
            if (late) result.onSuccess(discard)
        }

        val attempts = cancellation.register(Cancellation())
        try {
            val waiting = ArrayDeque(candidates)
            var headStart = 0L
            var running = 0
            var failure: Throwable? = null

            while (waiting.isNotEmpty() || running > 0) {
                cancellation.check()
                waiting.removeFirstOrNull()?.let { candidate ->
                    val own = attempts.register(Cancellation())
                    headStart = staggerMs(candidate)
                    running++
                    try {
                        pool.execute { finish(runCatching { attempt(candidate, own) }) }
                    } catch (e: OutOfMemoryError) {
                        // That's also what the system throws when it has no threads left. Others may still make it.
                        finish(Result.failure(e))
                    }
                }

                val result = if (waiting.isEmpty()) results.take() else results.poll(headStart, TimeUnit.MILLISECONDS)
                result ?: continue
                running--
                result.onSuccess { return it }.onFailure { failure = it }
            }
            cancellation.check()
            throw failure as? ConnectionException ?: ConnectionException(Failure.PROTOCOL, failure)
        } finally {
            synchronized(results) {
                over = true
                results.toList()
            }.forEach { it.onSuccess(discard) }
            cancellation.release(attempts)
        }
    }

    override fun close() {
        pool.shutdownNow()
    }
}
