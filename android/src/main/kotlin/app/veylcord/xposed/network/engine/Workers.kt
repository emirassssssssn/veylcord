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
     * A candidate starts when the one before it failed or took longer than [staggerMs], so earlier ones are preferred and
     * later ones often never start.
     *
     * @throws ConnectionException the last failure, if every attempt failed.
     */
    fun <C, T> race(
        candidates: List<C>,
        staggerMs: Long,
        cancellation: Cancellation,
        attempt: (candidate: C, cancellation: Cancellation) -> T,
    ): T {
        val results = LinkedBlockingQueue<Result<T>>()
        val attempts = cancellation.register(AttemptGroup())
        try {
            val waiting = ArrayDeque(candidates)
            var running = 0
            var failure: Throwable? = null

            while (waiting.isNotEmpty() || running > 0) {
                cancellation.check()
                waiting.removeFirstOrNull()?.let { candidate ->
                    val own = attempts.add()
                    running++
                    pool.execute { results += runCatching { attempt(candidate, own) } }
                }

                val result = if (waiting.isEmpty()) results.take() else results.poll(staggerMs, TimeUnit.MILLISECONDS)
                result ?: continue
                running--
                result.onSuccess { return it }.onFailure { failure = it }
            }
            cancellation.check()
            throw failure as? ConnectionException ?: ConnectionException(Failure.PROTOCOL, failure)
        } finally {
            cancellation.release(attempts)
        }
    }

    override fun close() {
        pool.shutdownNow()
    }

    private class AttemptGroup : AutoCloseable {
        private val attempts = mutableListOf<Cancellation>()
        private var closed = false

        fun add(): Cancellation = synchronized(this) {
            if (closed) throw ConnectionException(Failure.CANCELLED)
            Cancellation().also { attempts += it }
        }

        override fun close() {
            synchronized(this) {
                closed = true
                attempts.toList()
            }.forEach { it.cancel() }
        }
    }
}
