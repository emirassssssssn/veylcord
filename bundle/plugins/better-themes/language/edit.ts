import { parseTheme } from './syntax'
import type { Block, Declaration, Item, Span } from './syntax'

/**
 * Changes single values in the text of a theme.
 *
 * Comments, order, and everything else that somebody wrote stays as it is.
 */

/**
 * Where a value is, as the names of the blocks around it.
 *
 * `[['style', 'modules/chat/native/ChatView.tsx'], ['chat']]` is inside of
 * `style "modules/chat/native/ChatView.tsx" { chat { } }`.
 */
export type Path = readonly (readonly string[])[]

const Indent = '    '

const isSame = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((name, i) => name === b[i])

const isBlock = (item: Item): item is Block => item.type === 'block'

/** All blocks with exactly these names. The same block can be there more than once. */
function findBlocks(items: Item[], path: Path): Block[] {
    const [names, ...rest] = path
    const blocks = items
        .filter(isBlock)
        .filter(block => isSame(block.names, names!))
    return rest.length
        ? blocks.flatMap(block => findBlocks(block.items, rest))
        : blocks
}

function findDeclarations(
    items: Item[],
    path: Path,
    name: string,
): Declaration[] {
    const parts = path.length
        ? findBlocks(items, path).flatMap(block => block.items)
        : items
    return parts.filter(
        (item): item is Declaration =>
            item.type === 'declaration' && item.name === name,
    )
}

const read = (code: string, { start, end }: Span) => code.slice(start, end)

const replace = (code: string, { start, end }: Span, text: string) =>
    code.slice(0, start) + text + code.slice(end)

export const quote = (text: string) =>
    `"${text.replace(/[\\"]/g, '\\$&').replace(/\s+/g, ' ')}"`

export const toName = (name: string) =>
    /^[\w@$][\w.-]*$/.test(name) ? name : quote(name)

/** The text of a value, if the theme sets it with exactly this name. */
export function getValue(code: string, path: Path, name: string) {
    const found = findDeclarations(parseTheme(code).items, path, name).at(-1)
    return found && read(code, found.value)
}

/** All values of a block. */
export function getValues(code: string, path: Path): Record<string, string> {
    const values: Record<string, string> = {}
    for (const block of findBlocks(parseTheme(code).items, path))
        for (const item of block.items)
            if (item.type === 'declaration')
                values[item.name] = read(code, item.value)
    return values
}

/** The variables that the theme has at the top, without the `$`. */
export function getVariables(code: string): Record<string, string> {
    const variables: Record<string, string> = {}
    for (const item of parseTheme(code).items)
        if (item.type === 'declaration' && item.name.startsWith('$'))
            variables[item.name.slice(1)] = read(code, item.value)
    return variables
}

/** Sets a value, and creates the blocks around it where needed. */
export function setValue(
    code: string,
    path: Path,
    name: string,
    value: string,
): string {
    const { items } = parseTheme(code)
    const old = findDeclarations(items, path, name).at(-1)
    if (old) return replace(code, old.value, value)

    const text = `${toName(name)}: ${value};`
    if (!path.length) return insertAtTop(code, items, text)

    // The last one that exists, and then new blocks inside of it
    for (let known = path.length; known > 0; known--) {
        const block = findBlocks(items, path.slice(0, known)).at(-1)
        if (!block) continue
        return insert(code, block, createBlocks(path.slice(known), text))
    }

    const body = createBlocks(path, text)
    const before = code.trimEnd()
    return before ? `${before}\n\n${body}\n` : `${body}\n`
}

/** Removes a value, and the blocks around it that are empty then. */
export function removeValue(code: string, path: Path, name: string): string {
    let result = code
    while (true) {
        const found = findDeclarations(parseTheme(result).items, path, name).at(-1)
        if (!found) break
        result = cut(result, found)
    }
    return result === code ? code : removeEmpty(result, path)
}

/** Removes whole blocks with everything in them. */
export function removeBlock(code: string, path: Path): string {
    let result = code
    while (true) {
        const found = findBlocks(parseTheme(result).items, path).at(-1)
        if (!found) break
        result = cut(result, found)
    }
    return result === code ? code : removeEmpty(result, path.slice(0, -1))
}

function removeEmpty(code: string, path: Path): string {
    let result = code
    for (let depth = path.length; depth > 0; depth--) {
        const empty = findBlocks(
            parseTheme(result).items,
            path.slice(0, depth),
        ).filter(({ body }) => !read(result, body).trim())
        for (const block of empty.reverse()) result = cut(result, block)
    }
    return result
}

/** Cuts a part out, with its line if nothing else is on it. */
function cut(code: string, { start, end }: Span): string {
    const lineStart = code.lastIndexOf('\n', start - 1) + 1
    const nextLine = code.indexOf('\n', end)
    const lineEnd = nextLine < 0 ? code.length : nextLine

    const isAlone =
        !code.slice(lineStart, start).trim() && !code.slice(end, lineEnd).trim()
    if (!isAlone) {
        const after = code.slice(end).replace(/^[ \t]+/, ' ')
        return code.slice(0, start).replace(/[ \t]+$/, ' ') + after.trimStart()
    }

    const before = code.slice(0, lineStart)
    let after = code.slice(Math.min(code.length, lineEnd + 1))
    // Doesn't leave two empty lines behind each other, or one at the end
    if (!before.trim() || /\n[ \t]*\n$/.test(before))
        after = after.replace(/^([ \t]*\n)+/, '')
    return after.trim() ? before + after : before.replace(/\s+$/, '\n')
}

function createBlocks(path: Path, text: string): string {
    return path.reduceRight(
        (body, names) =>
            `${names.map(toName).join(' ')} {\n${indentLines(body, Indent)}\n}`,
        text,
    )
}

const indentLines = (text: string, indent: string) =>
    text.replace(/^(?=.)/gm, indent)

function getIndent(code: string, offset: number) {
    const lineStart = code.lastIndexOf('\n', offset - 1) + 1
    return /^[ \t]*/.exec(code.slice(lineStart, offset))![0]
}

/** Puts something at the end of a block. */
function insert(code: string, block: Block, text: string): string {
    const { body, items } = block
    const inside = read(code, body)
    const last = items.at(-1)

    const isOneLine = !inside.includes('\n') && !text.includes('\n')
    if (isOneLine && last) return insertAfter(code, last, last.end, ` ${text}`)

    const outer = getIndent(code, block.start)
    const indent =
        last && code.slice(body.start, last.start).includes('\n')
            ? getIndent(code, last.start)
            : outer + Indent
    const line = `\n${indentLines(text, indent)}`

    if (last) {
        const end = getLineEnd(code, last.end, body.end)
        if (code.slice(end, body.end).includes('\n'))
            return insertAfter(code, last, end, line)

        // The } is on the same line, and gets its own
        const short = code.slice(0, end) + code.slice(body.end)
        return insertAfter(short, last, end, `${line}\n${outer}`)
    }

    return replace(code, body, `${inside.trimEnd()}${line}\n${outer}`)
}

/** A comment behind a value stays with it. */
function getLineEnd(code: string, start: number, limit: number) {
    const comment =
        /^[ \t]*(\/\/[^\n]*|\/\*[^\n]*?\*\/[ \t]*(?=\n|$))/.exec(
            code.slice(start, limit),
        )
    return start + (comment?.[0].length ?? 0)
}

function insertAfter(code: string, item: Item, end: number, text: string) {
    const semicolon = needsSemicolon(code, item) ? ';' : ''
    return (
        code.slice(0, item.end) +
        semicolon +
        code.slice(item.end, end) +
        text +
        code.slice(end)
    )
}

const needsSemicolon = (code: string, item: Item) =>
    item.type === 'declaration' && code[item.end - 1] !== ';'

/** Variables are easier to find behind the others, or before the first block. */
function insertAtTop(code: string, items: Item[], text: string): string {
    const last = items.filter(item => item.type === 'declaration').at(-1)
    if (last)
        return insertAfter(
            code,
            last,
            getLineEnd(code, last.end, code.length),
            `\n${text}`,
        )

    const info = items.find(item => isBlock(item) && item.names[0] === '@theme')
    if (info)
        return replace(
            code,
            { start: info.end, end: info.end },
            `\n\n${text}`,
        )
    return code.trim() ? `${text}\n\n${code}` : `${text}\n`
}

/** All names of blocks right inside of another one. */
export function getBlockNames(code: string, path: Path): string[][] {
    const { items } = parseTheme(code)
    const inside = path.length
        ? findBlocks(items, path).flatMap(block => block.items)
        : items
    return inside.filter(isBlock).map(block => block.names)
}
