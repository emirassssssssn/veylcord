import { getPieces } from './pieces'
import { addRows, createRows, getTextWidth } from './rows'
import type { Highlighter, Kind } from './highlighter'
import type { FileIcon } from './icons'

/**
 * The places of everything in the picture of a file, as chats of computers
 * show it: the text, and a bar with the name, the size, and three buttons.
 */

/** The start of a file. */
export interface FileStart {
    lines: string[]
    /** In bytes. */
    size?: number
    /** The part of the file that `lines` has, from 0 to 1. */
    part: number
}

export interface CardText extends FileStart {
    name: string
    about: string
    highlight?: Highlighter
}

export interface Word {
    x: number
    text: string
    kind?: Kind
}

/** One file. A message with more of them has them below each other. */
export interface Box {
    /** The top of it. */
    y: number
    height: number
    /** The height of the part with the text. */
    textHeight: number
    rows: { y: number; words: Word[] }[]
    scrollbar: { y: number; height: number }
    name: string
    about: string
}

export interface CardLayout {
    width: number
    height: number
    textSize: number
    boxes: Box[]
}

/** All sizes are the ones of computers, where a letter has a size of 14. */
export const Sizes = {
    corner: 8,
    /** The space around the text. */
    padding: 18,
    /** The bar with the name. */
    footer: 60,
    footerPadding: 14,
    name: 14,
    about: 12,
    icon: 20,
    scrollbar: 6,
    /** The space around the scrollbar. */
    scrollbarMargin: 3,
    minScrollbar: 24,
    /** The space between two files. */
    gap: 8,
}

/** From the left to the right. */
export const CardButtons = ['language', 'open', 'more'] as const

/** The space that a button has. Its icon is in the middle. */
export const ButtonWidth = 36
const ButtonMargin = 6

/** Discord's font for code has the same width for all letters. */
const LetterWidth = 0.6

/** Short files have empty space below, as on computers. */
const Rows = { min: 6, max: 12 }
/** A message with more than one file needs a lot of room. */
const SmallRows = { min: 3, max: 6 }

/** About how wide the letters of names are. */
function getNameWidth(text: string) {
    let width = 0
    for (const letter of text)
        width += /[ijl.,'|!:;]/.test(letter)
            ? 0.27
            : /[mwMW@%]/.test(letter)
              ? 0.85
              : /[A-Z\d]/.test(letter) || letter > '\u0400'
                ? 0.68
                : 0.54
    return width * Sizes.name
}

/** Long names lose letters in the middle, as the ending tells the most. */
export function shortenName(name: string, width: number) {
    if (getNameWidth(name) <= width) return name
    const letters = [...name]
    const end = letters.slice(-8).join('')
    let size = letters.length - 8
    while (
        size > 1 &&
        getNameWidth(`${letters.slice(0, size).join('')}...${end}`) > width
    )
        size--
    return `${letters.slice(0, Math.max(1, size)).join('')}...${end}`
}

function layOutText(
    { lines, part, highlight }: CardText,
    maxRows: number,
    columns: number,
    wraps: boolean,
    letterWidth: number,
    rowHeight: number,
) {
    const shown = lines.slice(0, maxRows)
    const rows = createRows()
    if (wraps) addRows(rows, shown, columns)
    else
        shown.forEach((_, line) => {
            rows.lines.push(line)
            rows.starts.push(0)
        })

    const count = Math.min(maxRows, rows.lines.length)
    const lastLine = rows.lines[count - 1] ?? 0
    // More rows of the last line can be below
    const isWhole =
        part >= 1 && count === rows.lines.length && lastLine >= lines.length - 1

    return {
        /** The part of the file that is in the picture. */
        shownPart: isWhole
            ? 1
            : Math.min(0.95, ((lastLine + 1) / lines.length) * part),
        rows: Array.from({ length: count }, (_, index) => {
            const line = rows.lines[index]!
            const start = rows.starts[index]!
            const text = lines[line]!
            const isContinued = rows.lines[index + 1] === line
            const end = isContinued
                ? rows.starts[index + 1]!
                : wraps
                  ? text.length
                  : Math.min(text.length, columns)

            const words: Word[] = []
            const spans = highlight?.(lines, line) ?? []
            for (const piece of getPieces(start, end - start, spans)) {
                const from = start + piece.start
                const part = text.slice(from, start + piece.end)
                // Each word has its own place, also if a font is missing
                for (const { 0: word, index } of part.matchAll(/\S+/g))
                    words.push({
                        x:
                            Sizes.padding +
                            getTextWidth(text, start, from + index) *
                                letterWidth,
                        text: word,
                        kind: piece.kind,
                    })
            }
            return {
                // The bottom of the letters, which is where they are drawn
                y: Sizes.padding + (index + 0.72) * rowHeight,
                words,
            }
        }),
    }
}

export function layOutCard(
    files: CardText[],
    width: number,
    textSize: number,
    wraps: boolean,
): CardLayout {
    const letterWidth = textSize * LetterWidth
    const rowHeight = Math.round(textSize * 1.125)
    const columns = Math.max(
        8,
        Math.floor(
            (width - Sizes.padding * 2 - Sizes.scrollbarMargin) / letterWidth,
        ),
    )
    const limits = files.length > 1 ? SmallRows : Rows
    const buttons = CardButtons.length * ButtonWidth + ButtonMargin

    let y = 0
    const boxes = files.map((file): Box => {
        const { rows, shownPart } = layOutText(
            file,
            limits.max,
            columns,
            wraps,
            letterWidth,
            rowHeight,
        )
        const textHeight =
            Sizes.padding * 2 + Math.max(limits.min, rows.length) * rowHeight
        const room = textHeight - Sizes.scrollbarMargin * 2
        const box: Box = {
            y,
            height: textHeight + Sizes.footer,
            textHeight,
            rows,
            scrollbar: {
                y: Sizes.scrollbarMargin,
                height: Math.max(Sizes.minScrollbar, room * shownPart),
            },
            name: shortenName(
                file.name,
                width - Sizes.footerPadding - buttons - 8,
            ),
            about: file.about,
        }
        y += box.height + Sizes.gap
        return box
    })

    return { width, height: y - Sizes.gap, textSize, boxes }
}

/** Where the icon of a button starts. */
export const getButtonPlace = (
    { width }: CardLayout,
    { textHeight }: Box,
    index: number,
) => ({
    x:
        width -
        ButtonMargin -
        (CardButtons.length - index) * ButtonWidth +
        (ButtonWidth - Sizes.icon) / 2,
    y: textHeight + (Sizes.footer - Sizes.icon) / 2,
})

/** The file and the button at a place. Everything else opens the file. */
export function findButton(
    { width, boxes }: CardLayout,
    x: number,
    y: number,
): { index: number; button: FileIcon } {
    const index = Math.max(
        0,
        boxes.findLastIndex(box => y >= box.y),
    )
    const box = boxes[index]!
    const isInBar = y >= box.y + box.textHeight && y <= box.y + box.height
    const fromLeft =
        x - (width - ButtonMargin - CardButtons.length * ButtonWidth)
    const button = CardButtons[Math.floor(fromLeft / ButtonWidth)]
    return { index, button: (isInBar && fromLeft >= 0 && button) || 'open' }
}
