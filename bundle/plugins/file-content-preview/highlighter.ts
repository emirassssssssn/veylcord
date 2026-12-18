/** What a part of a text is. Each kind has its own color. */
export type Kind =
    | 'keyword'
    | 'string'
    | 'comment'
    | 'number'
    | 'function'
    | 'type'
    | 'property'

export interface Span {
    start: number
    end: number
    kind: Kind
}

export interface Rule {
    /** A regular expression without groups. */
    pattern: string
    /** Nothing means the kind of the mode. */
    kind?:
        | Kind
        | ((
              text: string,
              line: string,
              start: number,
              end: number,
          ) => Kind | undefined)
    /**
     * The mode that starts after it, such as the inside of a long comment.
     * `^` goes back to the one before, and `^name` goes on with another one.
     */
    next?: string
}

export interface Mode {
    /** The kind of everything that no rule finds. */
    kind?: Kind
    rules: Rule[]
    ignoresCase?: boolean
}

/** The rules of a language. A file starts in the mode `main`. */
export interface Grammar {
    main: Mode
    [name: string]: Mode
}

/** A mode, and the ones around it. There is only one object for each case. */
interface State {
    mode: string
    parent?: State
    depth: number
    inner: Map<string, State>
}

interface Line {
    text: string
    start: State
    end: State
    spans: Span[]
}

/** Longer lines are data, and nobody reads them. In characters. */
const MaxLength = 2000

/** How many lines above can matter, if the user jumps to the middle. */
const MaxLinesAbove = 300

const MaxDepth = 40

const NoSpans: Span[] = []

const createState = (mode: string, parent?: State): State => ({
    mode,
    parent,
    depth: parent ? parent.depth + 1 : 0,
    inner: new Map(),
})

function enter(state: State, mode: string) {
    if (state.depth >= MaxDepth) return state
    let next = state.inner.get(mode)
    if (!next) state.inner.set(mode, (next = createState(mode, state)))
    return next
}

/** The state after a rule with `next`. */
function move(state: State, next: string) {
    if (!next.startsWith('^')) return enter(state, next)
    const parent = state.parent ?? state
    return next === '^' ? parent : enter(parent, next.slice(1))
}

/**
 * Finds out which parts of lines have which kind.
 *
 * It only looks at the lines that are on the screen, and at some above them.
 */
export function createHighlighter(grammar: Grammar) {
    const patterns = new Map<string, RegExp>()
    const done = new Map<number, Line>()
    const first = createState('main')

    function getPattern(mode: string) {
        let pattern = patterns.get(mode)
        if (!pattern) {
            const { rules, ignoresCase } = grammar[mode]!
            pattern = new RegExp(
                rules.map(rule => `(${rule.pattern})`).join('|'),
                ignoresCase ? 'gi' : 'g',
            )
            patterns.set(mode, pattern)
        }
        return pattern
    }

    function read(text: string, start: State): Line {
        if (text.length > MaxLength)
            return { text, start, end: start, spans: NoSpans }

        const spans: Span[] = []
        function add(from: number, to: number, kind?: Kind) {
            if (!kind || from === to) return
            const last = spans.at(-1)
            if (last?.kind === kind && last.end === from) last.end = to
            else spans.push({ start: from, end: to, kind })
        }

        let state = start
        let at = 0
        // Rules can match nothing, only to change the mode
        for (let left = text.length * 2 + 8; left; left--) {
            const { rules, kind } = grammar[state.mode]!
            const pattern = getPattern(state.mode)
            pattern.lastIndex = at
            const match = pattern.exec(text)
            if (!match) break

            const from = match.index
            const to = from + match[0].length
            let i = 0
            while (match[i + 1] === undefined) i++
            const rule = rules[i]!

            add(at, from, kind)
            add(
                from,
                to,
                (typeof rule.kind === 'function'
                    ? rule.kind(match[0], text, from, to)
                    : rule.kind) ?? kind,
            )
            if (rule.next) state = move(state, rule.next)
            at = to
        }
        add(at, text.length, grammar[state.mode]!.kind)
        return { text, start, end: state, spans }
    }

    /** Uses what is there from before, if it's still right. */
    function get(text: string, index: number, start: State) {
        let line = done.get(index)
        if (line?.text !== text || line.start !== start) {
            line = read(text, start)
            done.set(index, line)
        }
        return line
    }

    /** Always the same list for the same line, so that rows don't change. */
    return (lines: string[], index: number): Span[] => {
        const end = Math.max(0, index - MaxLinesAbove)
        let from = index
        while (from > end && !done.has(from - 1)) from--

        let state = done.get(from - 1)?.end ?? first
        for (; from < index; from++) state = get(lines[from]!, from, state).end
        return get(lines[index]!, index, state).spans
    }
}

export type Highlighter = ReturnType<typeof createHighlighter>
