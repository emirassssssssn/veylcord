export const isPattern = (name: string) => name.includes('*')

type Matcher = (name: string) => boolean

/** The same patterns come back for thousands of names. */
const matchers = new Map<string, Matcher>()

/** What checks whether a name fits a pattern, where `*` stands for any text. */
export function getMatcher(pattern: string): Matcher {
    let matcher = matchers.get(pattern)
    if (!matcher) {
        // While somebody types, each letter can be a new pattern
        if (matchers.size >= 1000) matchers.clear()
        matchers.set(pattern, (matcher = createMatcher(pattern)))
    }
    return matcher
}

function createMatcher(pattern: string): Matcher {
    if (!isPattern(pattern)) return name => name === pattern

    const parts = pattern.split('*')
    const start = parts.shift()!
    const end = parts.pop()!
    return name => {
        const limit = name.length - end.length
        let at = start.length
        if (limit < at || !name.startsWith(start) || !name.endsWith(end))
            return false

        for (const part of parts) {
            const found = name.indexOf(part, at)
            if (found < 0 || found + part.length > limit) return false
            at = found + part.length
        }
        return true
    }
}

export const matches = (pattern: string, name: string) =>
    getMatcher(pattern)(name)

/** Whether a file fits. Without a folder, only the name of the file counts. */
export function matchesPath(pattern: string, path: string): boolean {
    if (matches(pattern, path)) return true
    if (pattern.includes('/')) return false

    const file = path.slice(path.lastIndexOf('/') + 1)
    return matches(pattern, file) || matches(pattern, file.split('.')[0]!)
}

/** The name that looks the most like a wrong one, if any does. */
export function findSimilar(
    name: string,
    names: Iterable<string>,
): string | undefined {
    const wanted = name.toLowerCase()
    let best: string | undefined
    // Short names look alike soon
    let bestDistance =
        wanted.length < 4 ? 2 : Math.max(2, Math.floor(wanted.length / 4)) + 1

    for (const other of names) {
        if (Math.abs(other.length - name.length) >= bestDistance) continue
        const distance = getDistance(wanted, other.toLowerCase(), bestDistance)
        if (distance < bestDistance) {
            best = other
            bestDistance = distance
        }
    }
    return best
}

/** How many letters have to change (Levenshtein). Stops at the limit. */
function getDistance(a: string, b: string, limit: number): number {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const next = [i]
        let lowest = i
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            const value = Math.min(
                row[j]! + 1,
                next[j - 1]! + 1,
                row[j - 1]! + cost,
            )
            next.push(value)
            lowest = Math.min(lowest, value)
        }
        if (lowest >= limit) return limit
        row = next
    }
    return row[b.length]!
}

/** For the end of a message about a wrong name. */
export function suggest(name: string, names: Iterable<string>): string {
    const similar = findSimilar(name, names)
    return similar ? `. Did you mean ${similar}?` : ''
}
