/** Times in seconds. */
export interface Log {
    total: number
    longest: number
    count: number
    /** By day, such as `2026-12-31`. */
    days: Record<string, number>
}

export const EmptyLog: Log = { total: 0, longest: 0, count: 0, days: {} }

const MaxDays = 60

/** Adds the time between two dates, split at midnight. */
export function addCall(log: Log, start: Date, end: Date): Log {
    const seconds = secondsBetween(start, end)
    const days = { ...log.days }

    let from = start
    while (from < end) {
        const midnight = new Date(
            from.getFullYear(),
            from.getMonth(),
            from.getDate() + 1,
        )
        const until = midnight < end ? midnight : end

        const key = dayKey(from)
        days[key] = (days[key] ?? 0) + secondsBetween(from, until)
        from = until
    }

    return {
        total: log.total + seconds,
        longest: Math.max(log.longest, seconds),
        count: log.count + 1,
        days: Object.fromEntries(Object.entries(days).sort().slice(-MaxDays)),
    }
}

/** The time of the last days, with today. */
export function sumDays(log: Log, now: Date, count: number): number {
    let sum = 0

    for (let i = 0; i < count; i++) {
        const day = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() - i,
        )
        sum += log.days[dayKey(day)] ?? 0
    }

    return sum
}

const secondsBetween = (start: Date, end: Date) =>
    Math.round((end.getTime() - start.getTime()) / 1000)

function dayKey(date: Date) {
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Such as `1 h 5 min`. */
export function formatDuration(seconds: number): string {
    if (seconds < 60) return `${seconds} s`

    const minutes = Math.floor(seconds / 60)
    const hours = Math.floor(minutes / 60)
    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}
