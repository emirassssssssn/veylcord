/**
 * Lines as they are on the screen. The plugin breaks long lines by itself, so
 * all rows have the same height. A list can then jump to any row right away,
 * and a file with one very long line isn't slow.
 */
export interface Rows {
    /** The line of each row. */
    lines: number[]
    /** Where each row starts in its line. */
    starts: number[]
    /** The width of the longest row, in normal letters. */
    widest: number
    /** How much text has rows, to see if there is more now. */
    done: { lines: number; end: number }
}

export const createRows = (): Rows => ({
    lines: [],
    starts: [],
    widest: 0,
    done: { lines: 0, end: 0 },
})

const TabSize = 4

/** Tabs and letters that can be wider, such as those of Asia and emoji. */
const Special = /[\t\u0900-\uffff]/
const LowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff

/** How many normal letters have the same width. */
function getWidth(code: number) {
    if (code === 9) return TabSize
    // Emoji are made of two codes, which have this width together
    if (code >= 0xd800 && code <= 0xdfff) return 1
    // Quotes, dashes, and the sign of the euro are in all fonts
    const isCommon = (code >= 0x2010 && code <= 0x2027) || code === 0x20ac
    return code >= 0x900 && !isCommon ? 2 : 1
}

/** Where the row ends that starts at `start`, and its width. */
function getRowEnd(
    line: string,
    start: number,
    columns: number,
    isPlain: boolean,
): [end: number, width: number] {
    const { length } = line
    let end = Math.min(length, start + columns)
    let width = end - start

    if (!isPlain) {
        width = 0
        for (end = start; end < length; end++) {
            const next = width + getWidth(line.charCodeAt(end))
            if (next > columns && end > start) break
            width = next
        }
        // Both halves of an emoji stay together
        if (
            end < length &&
            end - start > 1 &&
            LowSurrogate(line.charCodeAt(end))
        )
            end--
    }
    if (end === length) return [end, width]

    // Words stay together, if there is a space close to the end
    const first = start + Math.floor((end - start) * 0.6)
    for (let at = end; at > first; at--)
        if (line.charCodeAt(at - 1) === 32) return [at, width]
    return [end, width]
}

/**
 * Adds the rows of new lines. Does nothing if there are none.
 *
 * The last line of before can be longer now, so it's done again from its last
 * row on.
 */
export function addRows(rows: Rows, lines: string[], columns: number) {
    const done = { lines: lines.length, end: lines.at(-1)!.length }
    if (done.lines === rows.done.lines && done.end === rows.done.end) return
    rows.done = done

    let line = rows.lines.pop() ?? 0
    let start = rows.starts.pop() ?? 0

    for (; line < lines.length; line++, start = 0) {
        const text = lines[line]!
        const isPlain = !Special.test(text)
        do {
            const [end, width] = getRowEnd(text, start, columns, isPlain)
            rows.lines.push(line)
            rows.starts.push(start)
            rows.widest = Math.max(rows.widest, width)
            start = end
        } while (start < text.length)
    }
}

/** The row with a place in a line. */
export function findRow({ lines, starts }: Rows, line: number, at = 0) {
    let low = 0
    let high = lines.length - 1
    while (low < high) {
        const middle = Math.ceil((low + high) / 2)
        const isAfter =
            lines[middle]! > line ||
            (lines[middle] === line && starts[middle]! > at)
        if (isAfter) high = middle - 1
        else low = middle
    }
    return low
}

/** A tab has no fixed size in a text, so it becomes spaces on the screen. */
export const showTabs = (text: string) =>
    text.replaceAll('\t', ' '.repeat(TabSize))

/** How much room a part of a line needs. */
export function getTextWidth(line: string, start: number, end: number) {
    let width = 0
    for (let at = start; at < end; at++) width += getWidth(line.charCodeAt(at))
    return width
}
