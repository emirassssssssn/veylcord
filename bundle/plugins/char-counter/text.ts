export type CounterStyle = 'limit' | 'count' | 'left'

/** Below this share of the limit, the color changes. */
const WarningShare = 0.1

/** The text for a message. Without a limit, only its length is known. */
export function describeLength(
    length: number,
    limit: number | undefined,
    style: CounterStyle,
) {
    if (limit === undefined || style === 'count') return `${length}`
    return style === 'left' ? `${limit - length}` : `${length}/${limit}`
}

/** One of Discord's colors, which fit to light and dark themes. */
export function getColor(length: number, limit: number | undefined) {
    if (limit === undefined) return 'text-muted'
    if (length > limit) return 'text-feedback-critical'
    return limit - length <= limit * WarningShare
        ? 'text-feedback-warning'
        : 'text-muted'
}
