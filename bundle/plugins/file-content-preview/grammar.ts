import type { Grammar, Kind, Mode, Rule } from './highlighter'

/** The parts that many languages have in common. */

const split = (words = '') => words.split(' ').filter(Boolean)

/** A text between two signs, which ends with the line. */
const quoted = (sign: string): Rule => ({
    pattern: `${sign}(?:\\\\.|[^${sign}\\\\])*${sign}?`,
    kind: 'string',
})
export const DoubleQuoted = quoted('"')
export const SingleQuoted = quoted("'")

/** A comment or a text that can go on for many lines. */
export function createLong(
    name: string,
    kind: Kind,
    open: string,
    close: string,
) {
    const rule: Rule = { pattern: open, kind, next: name }
    const mode: Mode = { kind, rules: [{ pattern: close, next: '^' }] }
    // A sign after a backslash doesn't end a text
    if (kind === 'string') mode.rules.unshift({ pattern: '\\\\.' })
    return { rule, modes: { [name]: mode } }
}

export const LongComment = createLong('comment', 'comment', '\\/\\*', '\\*\\/')
export const TripleQuoted = createLong('text', 'string', '"""', '"""')

export const Numbers: Rule = {
    pattern:
        '\\b0[xX][\\da-fA-F_]+\\w*|\\b0[bB][01_]+\\w*|' +
        '\\b\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?\\w*',
    kind: 'number',
}

/** A slash can also start a comment. */
export const Operators: Rule = {
    pattern: '[-+*%=<>!&|^~?]+|\\/(?![\\/*])',
    kind: 'keyword',
}

export const Link: Rule = {
    pattern: 'https?:\\/\\/[^\\s<>"\')\\]]+',
    kind: 'property',
}

/** Such as `@Override`. */
export const Annotation: Rule = {
    pattern: '@[A-Za-z_][\\w.]*',
    kind: 'type',
}

/** A comment with `#`, which is also a part of some names. */
export const HashComment = '(?<![^\\s;])#.*'

interface WordOptions {
    keywords: string
    /** Values with a name. */
    constants?: string
    types?: string
    ignoresCase?: boolean
    /** What a word looks like. */
    word?: string
    /** Names with a capital letter are types, and `MAX_SIZE` is a value. */
    usesCapitals?: boolean
}

const Space = 32
const Dot = 46

/** If the next sign after some spaces is `(`. */
export function isCalled(line: string, end: number) {
    while (line.charCodeAt(end) === Space) end++
    return line[end] === '('
}

/** Names, and the words that mean something in a language. */
export function createWords({
    keywords,
    constants = 'true false null',
    types,
    ignoresCase = false,
    word = '[A-Za-z_$][\\w$]*',
    usesCapitals = true,
}: WordOptions) {
    const kinds = new Map<string, Kind>()
    for (const name of split(types)) kinds.set(name, 'type')
    for (const name of split(constants)) kinds.set(name, 'number')
    for (const name of split(keywords)) kinds.set(name, 'keyword')

    return {
        pattern: word,
        kind(
            text: string,
            line: string,
            start: number,
            end: number,
        ): Kind | undefined {
            // `map.delete` is a name, but `...new Set()` isn't
            const isMember =
                line.charCodeAt(start - 1) === Dot &&
                line.charCodeAt(start - 2) !== Dot
            const kind = kinds.get(ignoresCase ? text.toLowerCase() : text)
            if (kind && !isMember) return kind
            if (isCalled(line, end)) return 'function'
            if (!usesCapitals) return
            if (/^[A-Z][A-Z\d_]+$/.test(text)) return 'number'
            if (/^[A-Z]/.test(text)) return 'type'
        },
    } satisfies Rule
}

interface CodeOptions extends WordOptions {
    /** Comments up to the end of the line. */
    comment?: string
    hasLongComments?: boolean
    strings?: Rule[]
    /** Rules that come before all others. */
    rules?: Rule[]
    modes?: Record<string, Mode>
}

/** A language like most others. */
export const createCode = ({
    comment = '\\/\\/.*',
    hasLongComments = true,
    strings = [DoubleQuoted, SingleQuoted],
    rules = [],
    modes,
    ...options
}: CodeOptions): Grammar => ({
    main: {
        ignoresCase: options.ignoresCase,
        rules: [
            ...rules,
            { pattern: comment, kind: 'comment' },
            ...(hasLongComments ? [LongComment.rule] : []),
            ...strings,
            createWords(options),
            Numbers,
            Operators,
        ],
    },
    ...(hasLongComments && LongComment.modes),
    ...modes,
})
