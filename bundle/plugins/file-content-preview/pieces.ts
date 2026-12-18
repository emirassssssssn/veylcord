import type { Kind, Span } from './highlighter'
import type { Mark } from './search'

/** A part of a row that looks the same everywhere. */
export interface Piece {
    start: number
    end: number
    kind?: Kind
    mark?: Mark
}

/**
 * Cuts a row into parts, where the color of the text or its background changes.
 *
 * @param start Where the row starts in its line.
 * @param spans The colors of the line, with places that count from its start.
 * @param marks The matches of the search, with places that count from the row.
 */
export function getPieces(
    start: number,
    length: number,
    spans: Span[],
    marks: Mark[] = [],
) {
    const pieces: Piece[] = []
    let t = 0
    let m = 0
    while (spans[t] && spans[t]!.end <= start) t++

    for (let at = 0; at < length; ) {
        const span = spans[t]
        const mark = marks[m]
        const hasColor = !!span && span.start - start <= at
        const isMarked = !!mark && mark.start <= at
        const end = Math.min(
            length,
            span ? (hasColor ? span.end : span.start) - start : length,
            mark ? (isMarked ? mark.end : mark.start) : length,
        )

        pieces.push({
            start: at,
            end,
            kind: hasColor ? span.kind : undefined,
            mark: isMarked ? mark : undefined,
        })
        at = end
        if (hasColor && span.end - start <= at) t++
        if (isMarked && mark.end <= at) m++
    }
    return pieces
}
