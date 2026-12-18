import { useEffect, useState } from 'react'
import type { Reader } from './reader'

export interface Match {
    line: number
    start: number
}

/** A match, or the part of it that is in one row. */
export interface Mark {
    start: number
    end: number
    isCurrent: boolean
}

/** More than anyone looks at. */
export const MaxMatches = 2000

/** In milliseconds. The app stays smooth while it searches. */
const StepTime = 8
const TypingDelay = 200

/** Finds a text in lines. Capital letters make no difference. */
export function createSearch(query: string) {
    const matches: Match[] = []
    const pattern = new RegExp(
        query.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'),
        'gi',
    )
    let line = 0

    return {
        /** Always the same list, which gets longer. */
        matches,
        /** In characters. */
        size: query.length,
        /**
         * Goes on for some milliseconds.
         *
         * @param end The first line that it can't look at yet.
         * @returns If there is more to do.
         */
        run(lines: string[], end: number, time: number) {
            const stop = Date.now() + time
            for (let i = 1; line < end; i++) {
                if (matches.length >= MaxMatches) return false
                find(lines[line]!, line)
                line++
                if (i % 64 === 0 && Date.now() > stop) return true
            }
            return false
        },
    }

    function find(text: string, line: number) {
        pattern.lastIndex = 0
        let match = pattern.exec(text)
        while (match && matches.length < MaxMatches) {
            matches.push({ line, start: match.index })
            match = pattern.exec(text)
        }
    }
}

export type Search = ReturnType<typeof createSearch>

interface Result {
    query: string
    search?: Search
    count: number
    /** There can be more matches later. */
    isRunning: boolean
}

/** Searches the file, and downloads the rest of it meanwhile. */
export function useSearch(reader: Reader, query: string): Result {
    const [result, setResult] = useState<Result>()

    useEffect(() => {
        if (!query) return

        const search = createSearch(query)
        let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(
            step,
            TypingDelay,
        )

        function step() {
            timer = undefined
            const { status, lines } = reader.getState()
            const isComplete = status === 'done' || status === 'full'
            // The last line can still get longer
            const end = isComplete ? lines.length : lines.length - 1
            const hasMore = search.run(lines, end, StepTime)
            const count = search.matches.length
            const isRunning =
                hasMore ||
                (count < MaxMatches &&
                    (status === 'loading' || status === 'waiting'))

            setResult(last =>
                last?.search === search &&
                last.count === count &&
                last.isRunning === isRunning
                    ? last
                    : { query, search, count, isRunning },
            )
            if (hasMore) timer = setTimeout(step, 0)
            else if (isRunning) void reader.readMore()
        }

        const unsubscribe = reader.subscribe(() => {
            timer ??= setTimeout(step, 0)
        })
        return () => {
            unsubscribe()
            clearTimeout(timer)
        }
    }, [reader, query])

    return result?.query === query
        ? result
        : { query, count: 0, isRunning: !!query }
}

const NoMarks: Mark[] = []

/** The matches in one row, with places that count from its start. */
export function getMarks(
    { matches, size }: Search,
    current: Match | undefined,
    line: number,
    start: number,
    end: number,
) {
    let low = 0
    let high = matches.length
    while (low < high) {
        const middle = (low + high) >> 1
        const match = matches[middle]!
        const isBefore =
            match.line < line ||
            (match.line === line && match.start + size <= start)
        if (isBefore) low = middle + 1
        else high = middle
    }

    const marks: Mark[] = []
    for (; low < matches.length; low++) {
        const match = matches[low]!
        if (match.line !== line || match.start >= end) break
        marks.push({
            start: Math.max(0, match.start - start),
            end: Math.min(end, match.start + size) - start,
            isCurrent: match === current,
        })
    }
    // Always the same one, so that rows without a match don't change
    return marks.length ? marks : NoMarks
}
