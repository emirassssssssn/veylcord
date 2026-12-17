/**
 * Reads the text of a theme.
 *
 * Every part knows where it is in the text, so the pages of this plugin can change a value
 * without touching anything else, and a mistake can be shown with its line.
 */

export interface Span {
    start: number
    end: number
}

export interface Problem extends Span {
    message: string
    /** The theme works, but something in it has no effect. */
    isWarning?: boolean
}

export type Operator = '+' | '-' | '*' | '/'

export type Expression = Span &
    (
        | { type: 'number'; value: number; unit: '' | '%' }
        | { type: 'color'; hex: string }
        | { type: 'string'; text: string }
        | { type: 'word'; text: string }
        | { type: 'variable'; name: string }
        | { type: 'call'; name: string; args: Expression[] }
        | {
              type: 'operation'
              operator: Operator
              left: Expression
              right: Expression
          }
    )

export interface Declaration extends Span {
    type: 'declaration'
    name: string
    nameSpan: Span
    value: Expression
}

export interface Block extends Span {
    type: 'block'
    names: string[]
    nameSpan: Span
    /** The text between the braces. */
    body: Span
    items: Item[]
}

export type Item = Declaration | Block

export interface Sheet {
    items: Item[]
    problems: Problem[]
}

/** More than any real theme needs. Keeps pasted text from freezing the app. */
export const MaxCodeLength = 200_000

const MaxDepth = 24
const MaxProblems = 50

class SyntaxProblem extends Error {
    constructor(
        message: string,
        readonly start: number,
        readonly end = start + 1,
    ) {
        super(message)
    }
}

const isSpace = (char: string) => /\s/.test(char)

/**
 * What can be at one place in the text.
 *
 * A phone goes through a text much faster with these than letter by letter.
 */
const Spaces = /\s*/y
const Word = /[\w-]*/y
const Digits = /[\d.]*/y
const Letters = /[a-z%]*/iy
const Address = /[^)\s]*/y
/** Files have a slash in their name, but comments start with one. */
const Name = /(?:[\w\-.*@$]+|\/(?![*/]))*/y
/** The part of a text up to its end, or to something special. */
const PlainText: Record<string, RegExp> = {
    '"': /[^"\\\n]*/y,
    "'": /[^'\\\n]*/y,
}

const Slash = 47
/** Every letter above the space that isn't a special one. */
const isPlain = (char: number) => char > 32 && char < 127 && char !== Slash

const Units: Record<string, '' | '%'> = { '': '', px: '', deg: '', '%': '%' }

export function parse(code: string): Sheet {
    const problems: Problem[] = []
    let at = 0

    if (code.length > MaxCodeLength)
        return {
            items: [],
            problems: [
                {
                    message: `A theme can have up to ${MaxCodeLength} characters`,
                    start: MaxCodeLength,
                    end: code.length,
                },
            ],
        }

    const report = (message: string, start: number, end: number) => {
        if (problems.length < MaxProblems) problems.push({ message, start, end })
    }

    /** Takes what fits here, which can also be nothing. */
    function take(pattern: RegExp) {
        const start = at
        pattern.lastIndex = at
        pattern.test(code)
        at = pattern.lastIndex
        return code.slice(start, at)
    }

    /** Goes over spaces and comments. */
    function skip() {
        while (at < code.length) {
            if (isPlain(code.charCodeAt(at))) return
            take(Spaces)
            if (code.startsWith('//', at)) {
                const end = code.indexOf('\n', at)
                at = end < 0 ? code.length : end
            } else if (code.startsWith('/*', at)) {
                const end = code.indexOf('*/', at + 2)
                if (end < 0) {
                    report('This comment has no end. Add */', at, at + 2)
                    at = code.length
                } else at = end + 2
            } else return
        }
    }

    function readString() {
        const start = at
        const quote = code[at++]!
        let text = take(PlainText[quote]!)
        // Something behind a \ is never special
        while (code[at] === '\\' && at + 1 < code.length) {
            text += code[at + 1]
            at += 2
            text += take(PlainText[quote]!)
        }
        if (code[at] !== quote)
            throw new SyntaxProblem(
                `This text has no end. Add ${quote}`,
                start,
                at,
            )
        at++
        return text
    }

    const isQuote = () => code[at] === '"' || code[at] === "'"

    /** The name of a value or of a block. Nothing if there is none. */
    const readName = () => (isQuote() ? readString() : take(Name))

    /** Continues after a mistake with the next value. */
    function recover() {
        let depth = 0
        while (at < code.length) {
            const char = code[at]
            if (isQuote()) {
                try {
                    readString()
                } catch {}
                continue
            }
            if (code.startsWith('/*', at) || code.startsWith('//', at)) {
                skip()
                continue
            }
            if (char === '{') depth++
            else if (char === '}') {
                if (!depth) return
                depth--
                if (!depth) {
                    at++
                    return
                }
            } else if (char === ';' && !depth) {
                at++
                return
            }
            at++
        }
    }

    function readItems(depth: number): Item[] {
        const items: Item[] = []
        while (true) {
            skip()
            if (at >= code.length) return items
            if (code[at] === '}') {
                if (depth) return items
                report('There is no { for this }', at, at + 1)
                at++
                continue
            }
            if (code[at] === ';') {
                at++
                continue
            }

            const start = at
            try {
                items.push(readItem(depth))
            } catch (e) {
                if (!(e instanceof SyntaxProblem)) throw e
                report(e.message, e.start, e.end)
                if (at === start) at++
                recover()
            }
        }
    }

    function readItem(depth: number): Item {
        const start = at
        const names: string[] = []
        let nameEnd = at

        while (true) {
            skip()
            const char = code[at]
            if (char === '{') return readBlock(start, names, nameEnd, depth)
            if (char === ':') break
            if (char === ',' && names.length) {
                at++
                continue
            }

            const before = at
            const name = readName()
            if (at === before || !name) {
                if (names.length)
                    throw new SyntaxProblem(
                        `"${names.join(' ')}" needs a : with a value, or a { with more values`,
                        start,
                        nameEnd,
                    )
                throw new SyntaxProblem(`"${char}" can't be here`, at)
            }
            names.push(name)
            nameEnd = at
        }

        if (names.length !== 1)
            throw new SyntaxProblem(
                names.length
                    ? 'Only one name can be before a :'
                    : 'There is no name before this :',
                start,
                Math.max(nameEnd, start + 1),
            )

        at++
        skip()
        const value = readExpression(0)
        skip()

        const char = code[at]
        if (char !== undefined && char !== ';' && char !== '}')
            throw new SyntaxProblem(
                code.slice(value.end, at).includes('\n')
                    ? `"${names[0]}" needs a ; after its value`
                    : `"${char}" can't be here. Is there a ; missing?`,
                code.slice(value.end, at).includes('\n') ? start : at,
                code.slice(value.end, at).includes('\n') ? value.end : at + 1,
            )
        const end = char === ';' ? ++at : value.end

        return {
            type: 'declaration',
            name: names[0]!,
            nameSpan: { start, end: nameEnd },
            value,
            start,
            end,
        }
    }

    function readBlock(
        start: number,
        names: string[],
        nameEnd: number,
        depth: number,
    ): Block {
        const open = at
        if (!names.length)
            throw new SyntaxProblem('There is no name before this {', at)
        if (depth >= MaxDepth)
            throw new SyntaxProblem('There are too many { in each other', at)

        at++
        const items = readItems(depth + 1)
        const bodyEnd = at
        if (code[at] === '}') at++
        else report('There is no } for this {', open, open + 1)

        return {
            type: 'block',
            names,
            nameSpan: { start, end: nameEnd },
            body: { start: open + 1, end: bodyEnd },
            items,
            start,
            end: at,
        }
    }

    function readExpression(depth: number): Expression {
        let left = readTerm(depth)
        while (true) {
            const before = at
            skip()
            const operator = code[at]
            // "a -b" are two values, and "a - b" is one
            if (
                (operator !== '+' && operator !== '-') ||
                !isSpace(code[at + 1] ?? '')
            ) {
                at = before
                return left
            }
            at++
            skip()
            const right = readTerm(depth)
            left = {
                type: 'operation',
                operator,
                left,
                right,
                start: left.start,
                end: right.end,
            }
        }
    }

    function readTerm(depth: number): Expression {
        let left = readFactor(depth)
        while (true) {
            const before = at
            skip()
            const operator = code[at]
            if (operator !== '*' && operator !== '/') {
                at = before
                return left
            }
            at++
            skip()
            const right = readFactor(depth)
            left = {
                type: 'operation',
                operator,
                left,
                right,
                start: left.start,
                end: right.end,
            }
        }
    }

    function readFactor(depth: number): Expression {
        if (depth > MaxDepth)
            throw new SyntaxProblem('This value is too complicated', at)

        const start = at
        const char = code[at]
        if (char === undefined || char === ';' || char === '}')
            throw new SyntaxProblem('There is no value', Math.max(0, at - 1), at)

        if (char === '(') {
            at++
            skip()
            const inner = readExpression(depth + 1)
            skip()
            if (code[at] !== ')')
                throw new SyntaxProblem('There is no ) for this (', start)
            at++
            return { ...inner, start, end: at }
        }

        if (isQuote()) {
            const text = readString()
            return { type: 'string', text, start, end: at }
        }

        if (char === '#') {
            at++
            const digits = take(Word)
            if (!/^([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(digits))
                throw new SyntaxProblem(
                    `#${digits} is not a color. Colors look like #1e2030`,
                    start,
                    at,
                )
            return { type: 'color', hex: `#${digits}`, start, end: at }
        }

        if (char === '$') {
            at++
            const name = take(Word)
            if (!name)
                throw new SyntaxProblem('There is no name after this $', start)
            return { type: 'variable', name, start, end: at }
        }

        if (/[\d.]/.test(char) || (char === '-' && /[\d.]/.test(code[at + 1] ?? ''))) {
            if (char === '-') at++
            take(Digits)
            const digits = code.slice(start, at)
            const unit = Units[take(Letters).toLowerCase()]

            const value = Number(digits)
            if (!Number.isFinite(value) || unit === undefined)
                throw new SyntaxProblem(
                    `"${code.slice(start, at)}" is not a number`,
                    start,
                    at,
                )
            return { type: 'number', value, unit, start, end: at }
        }

        if (/[a-z_]/i.test(char)) {
            const text = take(Word)
            if (code[at] !== '(') return { type: 'word', text, start, end: at }

            const args = text === 'url' ? readUrl() : readArguments(depth)
            return { type: 'call', name: text, args, start, end: at }
        }

        throw new SyntaxProblem(`"${char}" can't be in a value`, at)
    }

    /** An address can be without quotes, like in CSS. */
    function readUrl(): Expression[] {
        const open = at++
        take(Spaces)

        const start = at
        const text = isQuote() ? readString() : take(Address)
        const end = at

        take(Spaces)
        if (code[at] !== ')')
            throw new SyntaxProblem('There is no ) for this (', open)
        at++
        return [{ type: 'string', text, start, end }]
    }

    function readArguments(depth: number): Expression[] {
        const open = at++
        const args: Expression[] = []
        while (true) {
            skip()
            if (code[at] === ')') {
                at++
                return args
            }
            if (args.length) {
                if (code[at] !== ',')
                    throw new SyntaxProblem(
                        at >= code.length || /[;}]/.test(code[at]!)
                            ? 'There is no ) for this ('
                            : 'There is a , missing between these values',
                        at >= code.length || /[;}]/.test(code[at]!) ? open : at,
                    )
                at++
                skip()
            }
            args.push(readExpression(depth + 1))
        }
    }

    const items = readItems(0)
    return { items, problems }
}

const recent: { code: string; sheet: Sheet }[] = []
const MaxRecent = 4

/**
 * Like {@link parse}, and remembers the last themes.
 *
 * The pages ask for each value of a theme on its own, and the text is the same for all of them.
 * Nobody may change what this gives back.
 */
export function parseTheme(code: string): Sheet {
    const at = recent.findIndex(known => known.code === code)
    const known = at < 0 ? { code, sheet: parse(code) } : recent[at]!
    if (at) {
        if (at > 0) recent.splice(at, 1)
        recent.unshift(known)
        recent.length = Math.min(recent.length, MaxRecent)
    }
    return known.sheet
}

/** Reads a single value, such as what somebody typed into a text field. */
export function parseValue(code: string): Expression | Problem {
    const prefix = 'value: '
    const { items, problems } = parse(prefix + code)
    const move = <T extends Span>(part: T): T => ({
        ...part,
        start: Math.max(0, part.start - prefix.length),
        end: Math.max(0, part.end - prefix.length),
    })

    const [problem] = problems
    if (problem) return move(problem)

    const [item] = items
    if (items.length !== 1 || item?.type !== 'declaration')
        return { message: 'This is not a value', start: 0, end: code.length }
    return item.value
}

export const isProblem = (value: Expression | Problem): value is Problem =>
    'message' in value

/** Finds the line of a place in the text, from 1. Good for many places in a row. */
export function createLineFinder(code: string) {
    const ends: number[] = []
    for (let at = code.indexOf('\n'); at >= 0; at = code.indexOf('\n', at + 1))
        ends.push(at)

    return (offset: number) => {
        const after = ends.findIndex(end => end >= offset)
        return (after < 0 ? ends.length : after) + 1
    }
}
