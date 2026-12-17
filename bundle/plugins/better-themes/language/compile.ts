import { blend, getAlpha, getContrast } from './color'
import { evaluate, fail, getHost, usesOwn, ValueError } from './evaluate'
import {
    ChatKinds,
    CornerKind,
    IconKinds,
    LayoutKinds,
    SizeKind,
    TextKinds,
    VariantKinds,
} from './kinds'
import { getMatcher, isPattern, matchesPath, suggest } from './match'
import { Bases, getPaletteColors, PaletteColors } from './palette'
import {
    readFont,
    readNumber,
    readStyleValue,
    readWord,
    StyleProps,
    toOwnValue,
    toPropName,
} from './style-props'
import { isProblem, parseTheme, parseValue } from './syntax'
import { getLayeredIcon } from './theme'
import type { Hex } from './color'
import type { Picture, Scope, Value } from './evaluate'
import type { Base, ColorTables, Palette } from './palette'
import type { NumberKind, StyleValue } from './style-props'
import type { Block, Declaration, Expression, Span } from './syntax'
import type {
    Change,
    ChatRule,
    CompiledTheme,
    CompileOptions,
    IconRule,
    TextRule,
} from './theme'

export const Corners: Readonly<Record<string, number>> = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
    /** Circles and pills. Not part of `*`. */
    round: 2147483647,
}

export const ChatFits = [
    'cover',
    'contain',
    'stretch',
    'center',
    'repeat',
] as const

export const SectionNames = [
    '@theme',
    'palette',
    'colors',
    'raw',
    'sizes',
    'corners',
    'layout',
    'text',
    'icons',
    'style',
    'chat',
] as const

const InfoNames = ['name', 'author', 'description', 'version', 'base']
const MaxInfoLength: Record<string, number> = {
    name: 40,
    author: 40,
    description: 200,
    version: 20,
}

const MaxProblems = 100
/** Looking for a similar name goes through thousands of them, so only the first mistakes get one. */
const MaxSuggestions = 5
/** Below this, nobody can read a text anymore. */
const MinContrast = 2

const NoSpan: Span = { start: 0, end: 0 }

/** As Discord has it, whatever came before. */
const isDefault = (expression: Expression) =>
    expression.type === 'word' && expression.text === 'default'

const isNone = (value: Value) => value.type === 'text' && value.text === 'none'

/** What `own()` can be, to find mistakes in a value before it is used. */
const Samples: Value[] = [
    { type: 'number', value: 12, unit: '' },
    { type: 'color', hex: '#808080' },
]

const Words = { true: true, on: true, false: false, off: false }

const readBoolean = (value: Value, span: Span) =>
    Words[readWord(value, Object.keys(Words), span) as keyof typeof Words]

const readColor = (value: Value, span: Span): Hex =>
    value.type === 'color'
        ? value.hex
        : fail('This needs a color, such as #5865f2', span)

/**
 * Makes everything that a theme changes out of its text.
 *
 * A mistake never stops the rest of the theme.
 */
export function compile(
    code: string,
    tables: ColorTables,
    { base = 'dark', known }: CompileOptions = {},
): CompiledTheme {
    const { items, ...sheet } = parseTheme(code)
    const problems = [...sheet.problems]

    const theme: CompiledTheme = {
        info: {},
        base,
        semantic: {},
        raw: {},
        sizes: [],
        corners: [],
        text: { rules: [] },
        layout: {},
        icons: [],
        styles: [],
        chat: {},
        hosts: [],
        problems,

        read(text, own) {
            const expression = parseValue(text)
            if (isProblem(expression)) return { mistake: expression.message }
            if (isDefault(expression)) return {}
            try {
                const value = evaluate(expression, {
                    ...scope,
                    own: toOwnValue(own),
                })
                return { value }
            } catch (e) {
                if (!(e instanceof ValueError)) throw e
                return { mistake: e.message }
            }
        },
    }

    const report = (
        message: string,
        { start, end }: Span,
        isWarning = false,
    ) => {
        if (problems.length >= MaxProblems) return
        problems.push(
            isWarning
                ? { message, start, end, isWarning }
                : { message, start, end },
        )
    }

    /** Runs something that can find a mistake in the text. */
    function attempt(action: () => void) {
        try {
            action()
        } catch (e) {
            if (!(e instanceof ValueError)) throw e
            report(e.message, e)
        }
    }

    /** Nobody reads them while a theme is only shown. */
    let suggestions = known ? MaxSuggestions : 0
    const suggestName = (name: string, names: Iterable<string>) =>
        suggestions-- > 0 ? suggest(name, names) : ''

    const busy = new Set<string>()

    /** Finds a value, unless it needs itself. */
    function guard<T>(name: string, span: Span, find: () => T): T {
        if (busy.has(name)) fail(`${name} needs itself`, span)
        busy.add(name)
        try {
            return find()
        } finally {
            busy.delete(name)
        }
    }

    /// COLORS

    const sections = new Map<string, Block[]>()
    const getSections = (name: (typeof SectionNames)[number]) =>
        sections.get(name) ?? []

    const variables = new Map<string, Declaration>()
    const variableValues = new Map<string, Value>()
    /** The value that each color gets, by the name of the color. */
    const semanticItems = new Map<string, Declaration>()
    const rawItems = new Map<string, Declaration>()
    const semanticDone = new Map<string, Hex | undefined>()
    const rawDone = new Map<string, Hex | undefined>()

    function resolve(
        name: string,
        findRaw: (name: string) => Hex | undefined,
    ): Hex | undefined {
        const reference = Object.hasOwn(tables.semantic, name)
            ? tables.semantic[name]![Bases[theme.base]]
            : undefined
        const hex = reference && findRaw(reference.raw)
        if (!hex || reference.opacity >= 1) return hex

        const alpha = Math.round(reference.opacity * 255)
        return hex.slice(0, 7) + alpha.toString(16).padStart(2, '0')
    }

    const getDiscordRaw = (name: string) =>
        Object.hasOwn(tables.raw, name) ? tables.raw[name] : undefined

    let paletteColors: ReturnType<typeof getPaletteColors> | undefined
    const getPalette = () =>
        (paletteColors ??= getPaletteColors(
            readPalette(),
            Bases[theme.base],
            tables,
        ))

    function readPalette(): Palette {
        const palette: Palette = {}
        for (const block of getSections('palette'))
            guard('The palette', block.nameSpan, () =>
                eachValue(block, ({ name, nameSpan, value }) => {
                    if (!Object.hasOwn(PaletteColors, name))
                        fail(
                            `The palette has no ${name}${suggest(name, Object.keys(PaletteColors))}`,
                            nameSpan,
                        )
                    delete palette[name as keyof Palette]
                    if (isDefault(value)) return

                    const hex = readColor(evaluate(value, scope), value)
                    if (getAlpha(hex) < 1)
                        fail("A color of the palette can't be see-through", value)
                    palette[name as keyof Palette] = hex
                }),
            )
        return palette
    }

    /** A color with the changes of the theme. */
    function getColor(
        name: string,
        items: Map<string, Declaration>,
        done: Map<string, Hex | undefined>,
        findOwn: () => Hex | undefined,
        findDiscord: () => Hex | undefined,
    ) {
        if (done.has(name)) return done.get(name)

        const item = items.get(name)
        let hex = findOwn()
        if (item && isDefault(item.value)) hex = findDiscord()
        else if (item) {
            const own: Value | undefined = hex
                ? { type: 'color', hex }
                : undefined
            hex = guard(name, item.nameSpan, () =>
                readColor(evaluate(item.value, { ...scope, own }), item.value),
            )
        }
        done.set(name, hex)
        return hex
    }

    const getRaw = (name: string) =>
        getColor(
            name,
            rawItems,
            rawDone,
            () => getPalette().raw[name] ?? getDiscordRaw(name),
            () => getDiscordRaw(name),
        )

    const getSemantic = (name: string) =>
        getColor(
            name,
            semanticItems,
            semanticDone,
            () => getPalette().semantic[name] ?? resolve(name, getRaw),
            () => resolve(name, getDiscordRaw),
        )

    const scope: Scope = {
        variables: () => variables.keys(),
        getVariable(name) {
            const item = variables.get(name)
            if (!item) return
            const known = variableValues.get(name)
            if (known) return known

            const value = guard(`$${name}`, item.nameSpan, () =>
                evaluate(item.value, scope),
            )
            variableValues.set(name, value)
            return value
        },
        getColor: name =>
            Object.hasOwn(tables.semantic, name)
                ? getSemantic(name)
                : Object.hasOwn(tables.raw, name)
                  ? getRaw(name)
                  : undefined,
        getDiscordColor: name =>
            resolve(name, getDiscordRaw) ?? getDiscordRaw(name),
    }

    /// VALUES

    /** @param read Checks the value, and throws if it is a wrong one. */
    function createChange<T>(
        expression: Expression,
        read: (value: Value, span: Span) => T,
    ): Change<T> {
        if (isDefault(expression)) return () => undefined
        if (!usesOwn(expression)) {
            const result = read(evaluate(expression, scope), expression)
            return () => result
        }

        const mistakes: unknown[] = []
        for (const own of Samples)
            try {
                read(evaluate(expression, { ...scope, own }), expression)
                break
            } catch (e) {
                mistakes.push(e)
            }
        if (mistakes.length === Samples.length) throw mistakes[0]

        const done = new Map<unknown, T | undefined>()
        return discordValue => {
            if (done.has(discordValue)) return done.get(discordValue)

            let result: T | undefined
            const own = toOwnValue(discordValue)
            if (own)
                try {
                    result = read(
                        evaluate(expression, { ...scope, own }),
                        expression,
                    )
                } catch {
                    // Doesn't fit to what Discord has here, so that stays
                }
            if (done.size < 500) done.set(discordValue, result)
            return result
        }
    }

    const createNumberChange = (value: Expression, kind: NumberKind) =>
        createChange(value, (result, span) => readNumber(result, kind, span))

    function addHost(picture: Picture) {
        const host = 'url' in picture && getHost(picture.url)
        if (host && !theme.hosts.includes(host)) theme.hosts.push(host)
        return picture
    }

    /** Goes through the values of a block that can't have other blocks. */
    function eachValue(block: Block, action: (item: Declaration) => void) {
        for (const item of block.items)
            attempt(() => {
                if (item.type === 'block')
                    fail(
                        `${block.names[0]} only has values, and no blocks`,
                        item.nameSpan,
                    )
                else action(item)
            })
    }

    /** The names that a name or a pattern stands for, with a warning if there are none. */
    function findNames(
        name: string,
        span: Span,
        names: ReadonlySet<string>,
        what: string,
    ): readonly string[] {
        const found = isPattern(name)
            ? [...names].filter(getMatcher(name))
            : names.has(name)
              ? [name]
              : []
        if (!found.length)
            report(
                `This version of Discord has no ${what} ${name}${suggestName(name, names)}`,
                span,
                true,
            )
        return found
    }

    /** Reads the values of a block that each have their own kind. */
    function readProps<T extends object>(
        block: Block,
        props: Record<string, (value: Expression) => T>,
        what: string,
    ): T {
        const result = {} as T
        eachValue(block, ({ name, nameSpan, value }) => {
            if (!Object.hasOwn(props, name))
                fail(
                    `${what} has no ${name}${suggest(name, Object.keys(props))}`,
                    nameSpan,
                )
            Object.assign(result, props[name]!(value))
        })
        return result
    }

    /// SECTIONS

    function readInfo(block: Block) {
        eachValue(block, ({ name, nameSpan, value }) => {
            if (!InfoNames.includes(name))
                fail(
                    `@theme has no ${name}${suggest(name, InfoNames)}`,
                    nameSpan,
                )
            const result = evaluate(value, scope)
            if (name === 'base') {
                theme.base = theme.info.base = readWord(
                    result,
                    Object.keys(Bases),
                    value,
                ) as Base
                return
            }

            // One line, so a name can't push the rest of a page away
            const text =
                result.type === 'text'
                    ? result.text.trim().replace(/\s+/g, ' ')
                    : result.type === 'number'
                      ? `${result.value}`
                      : ''
            const max = MaxInfoLength[name]!
            if (!text || text.length > max)
                fail(`This needs a text with up to ${max} letters`, value)
            theme.info[name as 'name'] = text
        })
    }

    function readColors(
        blocks: Block[],
        table: object,
        values: Map<string, Declaration>,
    ) {
        if (!blocks.length) return
        const names = new Set(Object.keys(table))
        const exact: [string, Declaration][] = []
        for (const block of blocks)
            eachValue(block, item => {
                const { name, nameSpan } = item
                for (const found of findNames(name, nameSpan, names, 'color'))
                    if (isPattern(name)) values.set(found, item)
                    else exact.push([found, item])
            })
        // A name says more than a pattern, wherever it is
        for (const [name, item] of exact) values.set(name, item)
    }

    /** Finds the mistakes in colors, and puts the others into the theme. */
    function addColors(
        values: Map<string, Declaration>,
        colors: Record<string, Hex>,
        find: (name: string) => Hex | undefined,
    ) {
        /** One mistake in a pattern isn't a hundred mistakes. */
        const wrong = new Set<Declaration>()
        for (const [name, item] of values) {
            if (wrong.has(item)) continue
            try {
                const hex = find(name)
                if (hex) colors[name] = hex
            } catch (e) {
                if (!(e instanceof ValueError)) throw e
                wrong.add(item)
                report(e.message, e)
            }
        }
    }

    function readSizes(block: Block) {
        eachValue(block, ({ name, nameSpan, value }) => {
            if (known?.sizes) findNames(name, nameSpan, known.sizes, 'size')
            theme.sizes.push({
                pattern: name,
                change: createNumberChange(value, SizeKind),
            })
        })
    }

    function readCorners(block: Block) {
        eachValue(block, ({ name, nameSpan, value }) => {
            if (name !== '*' && !Object.hasOwn(Corners, name))
                fail(
                    `There is no corner ${name}. The names are ${Object.keys(Corners).join(', ')}`,
                    nameSpan,
                )
            theme.corners.push({
                pattern: name,
                change: createNumberChange(value, CornerKind),
            })
        })
    }

    function readLayout(block: Block) {
        const { layout } = theme
        const names = ['spacing', 'shadows']
        eachValue(block, ({ name, nameSpan, value }) => {
            if (!names.includes(name))
                fail(`layout has no ${name}${suggest(name, names)}`, nameSpan)

            delete layout[name as keyof typeof layout]
            if (isDefault(value)) return

            const result = evaluate(value, scope)
            if (name === 'spacing')
                layout.spacing = readNumber(result, LayoutKinds.spacing, value)
            else layout.shadows = readBoolean(result, value)
        })
    }

    const TextProps: Record<string, (value: Expression) => Partial<TextRule>> =
        {
            size: value => ({
                size: createNumberChange(value, VariantKinds.size),
            }),
            'line-height': value => ({
                lineHeight: createNumberChange(
                    value,
                    VariantKinds['line-height'],
                ),
            }),
            'letter-spacing': value => ({
                letterSpacing: createNumberChange(
                    value,
                    VariantKinds['letter-spacing'],
                ),
            }),
            family: value => ({ family: createChange(value, readFont) }),
            uppercase: value => ({
                uppercase: createChange(value, readBoolean),
            }),
        }

    function readText(block: Block) {
        const { text } = theme
        const names = ['family', 'code-family', 'scale', 'letter-spacing']
        for (const item of block.items)
            attempt(() => {
                if (item.type === 'block') {
                    const rule = readProps(item, TextProps, 'A text')
                    for (const name of item.names) {
                        if (known?.texts)
                            findNames(name, item.nameSpan, known.texts, 'text')
                        text.rules.push({ ...rule, pattern: name })
                    }
                    return
                }

                const { name, nameSpan, value } = item
                if (!names.includes(name))
                    fail(`text has no ${name}${suggest(name, names)}`, nameSpan)

                const result = isDefault(value)
                    ? undefined
                    : evaluate(value, scope)
                if (name === 'family')
                    text.family = result && readFont(result, value)
                else if (name === 'code-family')
                    text.codeFamily = result && readFont(result, value)
                else if (name === 'scale')
                    text.scale =
                        result && readNumber(result, TextKinds.scale, value)
                else
                    text.letterSpacing =
                        result &&
                        readNumber(result, TextKinds['letter-spacing'], value)
            })
    }

    const createIconColor = (expression: Expression) =>
        createChange(expression, (value, span) =>
            isNone(value) ? ('none' as const) : readColor(value, span),
        )

    const createIconImage = (expression: Expression) =>
        createChange(expression, (value, span) => {
            if (value.type !== 'picture')
                return fail(
                    'This needs a picture, such as icon(StarIcon) or url("https://...")',
                    span,
                )
            const { picture } = value
            if ('icon' in picture && known?.icons && !known.icons.has(picture.icon))
                report(
                    `This version of Discord has no icon ${picture.icon}${suggestName(picture.icon, known.icons)}`,
                    span,
                    true,
                )
            return addHost(picture)
        })

    const IconProps: Record<string, (value: Expression) => Partial<IconRule>> =
        {
            image: value => ({ image: createIconImage(value) }),
            color: value => ({ color: createIconColor(value) }),
            scale: value => ({
                scale: createNumberChange(value, IconKinds.scale),
            }),
            rotate: value => ({
                rotate: createNumberChange(value, IconKinds.rotate),
            }),
            opacity: value => ({
                opacity: createNumberChange(value, IconKinds.opacity),
            }),
            flip: value => ({ flip: createChange(value, readBoolean) }),
            hidden: value => ({ hidden: createChange(value, readBoolean) }),
        }

    /** The short way, such as `StarIcon: #fa0` or `StarIcon: icon(HeartIcon)`. */
    function readShortIcon(value: Expression): Partial<IconRule> {
        if (isDefault(value))
            return Object.assign(
                {},
                ...Object.values(IconProps).map(read => read(value)),
            )
        const isImage =
            !usesOwn(value) && evaluate(value, scope).type === 'picture'
        return isImage
            ? { image: createIconImage(value) }
            : { color: createIconColor(value) }
    }

    function readIcons(block: Block) {
        const icons = known?.icons && new Set(known.icons)
        for (const name of known?.icons ?? [])
            if (name.endsWith('-primary'))
                icons?.add(getLayeredIcon(name) ?? name)
        for (const item of block.items)
            attempt(() => {
                const isBlock = item.type === 'block'
                const names = isBlock ? item.names : [item.name]
                if (icons)
                    for (const name of names)
                        findNames(name, item.nameSpan, icons, 'icon')

                const rule = isBlock
                    ? readProps(item, IconProps, 'An icon')
                    : readShortIcon(item.value)
                for (const pattern of names)
                    theme.icons.push({ ...rule, pattern })
            })
    }

    function readStyles(block: Block) {
        const paths = block.names.slice(1)
        if (!paths.length)
            fail(
                'This needs the part it is for, such as style "ChatInput" { }',
                block.nameSpan,
            )
        for (const path of paths)
            if (known?.paths && !known.paths.some(p => matchesPath(path, p)))
                report(
                    `${path} wasn't on the screen yet. Open its page in Discord once to check the name`,
                    block.nameSpan,
                    true,
                )

        for (const part of block.items)
            attempt(() => {
                if (part.type === 'block') readStylePart(paths, part)
                else
                    fail(
                        `${part.name} has to be in the part that it is for, such as container { }`,
                        part.nameSpan,
                    )
            })
    }

    function readStylePart(paths: string[], part: Block) {
        eachValue(part, ({ name, nameSpan, value }) => {
            const prop = toPropName(name)
            if (!Object.hasOwn(StyleProps, prop))
                fail(
                    `There is no style ${name}${suggest(prop, Object.keys(StyleProps))}`,
                    nameSpan,
                )
            const change = createChange<StyleValue>(value, (result, span) =>
                readStyleValue(StyleProps[prop]!, result, span),
            )
            for (const path of paths)
                for (const key of part.names)
                    theme.styles.push({
                        path,
                        key,
                        prop,
                        canAdd: !isPattern(path) && !isPattern(key),
                        change,
                    })
        })
    }

    function readChat(block: Block) {
        const { chat } = theme
        const names = ['image', 'dim', 'blur', 'fit']
        eachValue(block, ({ name, nameSpan, value }) => {
            if (!names.includes(name))
                fail(`chat has no ${name}${suggest(name, names)}`, nameSpan)

            delete chat[name as keyof ChatRule]
            const result = isDefault(value) ? undefined : evaluate(value, scope)
            if (!result || (name === 'image' && isNone(result))) return

            if (name === 'dim')
                chat.dim = readNumber(result, ChatKinds.dim, value)
            else if (name === 'blur')
                chat.blur = readNumber(result, ChatKinds.blur, value)
            else if (name === 'fit')
                chat.fit = readWord(result, ChatFits, value) as ChatRule['fit']
            else if (result.type === 'picture' && 'url' in result.picture) {
                addHost(result.picture)
                chat.image = result.picture.url
            } else
                fail('This needs a picture, such as url("https://...")', value)
        })
    }

    /// START

    for (const item of items) {
        if (item.type === 'declaration') {
            if (/^\$./.test(item.name)) variables.set(item.name.slice(1), item)
            else
                report(
                    `${item.name} has to be in a block, or start with a $`,
                    item.nameSpan,
                )
            continue
        }

        const name = item.names[0]!
        if (!(SectionNames as readonly string[]).includes(name))
            report(
                `There is no ${name}${suggest(name, SectionNames)}`,
                item.nameSpan,
            )
        else if (name !== 'style' && item.names.length > 1)
            report(`${name} can't have a name behind it`, item.nameSpan)
        else sections.set(name, [...(sections.get(name) ?? []), item])
    }

    // The base first, as every color depends on it
    for (const block of getSections('@theme')) readInfo(block)
    readColors(getSections('raw'), tables.raw, rawItems)
    readColors(getSections('colors'), tables.semantic, semanticItems)

    // Also finds mistakes in variables that nothing uses
    for (const [name, { value }] of variables)
        if (!usesOwn(value)) attempt(() => void scope.getVariable(name))
        else report('A variable has no own()', value)

    for (const [name, hex] of Object.entries(getPalette().raw))
        if (hex !== tables.raw[name]) theme.raw[name] = hex
    Object.assign(theme.semantic, getPalette().semantic)
    addColors(rawItems, theme.raw, getRaw)
    addColors(semanticItems, theme.semantic, getSemantic)

    for (const block of getSections('sizes')) readSizes(block)
    for (const block of getSections('corners')) readCorners(block)
    for (const block of getSections('layout')) readLayout(block)
    for (const block of getSections('text')) readText(block)
    for (const block of getSections('icons')) readIcons(block)
    for (const block of getSections('style')) attempt(() => readStyles(block))
    for (const block of getSections('chat')) readChat(block)

    attempt(() => {
        const background = getSemantic(PaletteColors.background)
        const text = getSemantic(PaletteColors.text)
        if (!background || !text) return
        if (getContrast(blend(text, background), background) >= MinContrast)
            return

        const place =
            semanticItems.get(PaletteColors.text) ??
            semanticItems.get(PaletteColors.background) ??
            getSections('palette')[0]?.nameSpan ??
            NoSpan
        report('The text is hard to read on this background', place, true)
    })

    // The same mistake can be found on more than one way
    const seen = new Set<string>()
    theme.problems = problems
        .filter(({ start, message }) => {
            const key = `${start}/${message}`
            return !seen.has(key) && seen.add(key)
        })
        .sort((a, b) => a.start - b.start)
    return theme
}
