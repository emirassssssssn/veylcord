import { Corners } from '../language/compile'
import { matches, matchesPath } from '../language/match'
import {
    CornerProps,
    SpacingProps,
    TransformProps,
} from '../language/style-props'
import { mergeRules } from '../language/theme'
import { replaceFont } from './fonts'
import type { StyleValue } from '../language/style-props'
import type { CompiledTheme, StyleRule } from '../language/theme'

/**
 * Changes the styles of single parts of Discord.
 *
 * Each part makes its styles with `createStyles`, so this only has to look at what comes out of it.
 */

export type Style = Record<string, unknown>
export type Styles = Record<string, Style>

type UseStyles = (...args: any[]) => Styles
type CreateStyles = (definition: unknown) => UseStyles

/** The exports of `design/components/Styles/native/createStyles.tsx`. */
export interface StyleModule {
    createStyles: CreateStyles
    createLegacyClassComponentStyles?: CreateStyles
    createNativeStyleProperties?: (
        definition: unknown,
    ) => (...args: any[]) => unknown
}

/** One file of Discord with styles. */
interface Part {
    /** Known once the file is loaded completely. */
    path?: string
    /** The last styles that it used. More than one for a file with more of them. */
    sheets: Map<object, Styles>
    /** When it was last on the screen, compared to the others. */
    usedAt: number
}

export type StyleTheme = Pick<
    CompiledTheme,
    'corners' | 'layout' | 'styles' | 'text'
>

/** A part of Discord to mark, so it is easy to see what it is. */
export interface Mark {
    path: string
    key: string
}

export interface StyleEngine {
    /** Has to happen before anything uses the module. */
    install(module: StyleModule): void
    show(theme: StyleTheme | null): void
    mark(mark: Mark | null): void
    getMark(): Mark | null
    /** The files of everything that was on the screen, the last one first. */
    getPaths(): string[]
    /** The styles of a part as Discord has them, if it was on the screen. */
    getDiscordStyles(path: string): Styles | undefined
    /** Call it before a module starts. */
    enterModule(id: number): void
    /** Call it after a module is ready. */
    leaveModule(id: number): void
    nameModule(id: number, path: string): void
}

const MarkStyle: Style = {
    backgroundColor: '#ff2d7866',
    borderColor: '#ff2d78',
    borderWidth: 2,
}

export function createStyleEngine(getRevision: () => number): StyleEngine {
    const parts = new Map<number, Part>()
    /** The modules that are starting right now, each because of the one before. */
    const starting: number[] = []
    let clock = 0

    let theme: StyleTheme | null = null
    let mark: Mark | null = null
    let change = createStyleChange(null, null)
    /** The changed version of styles that Discord made. */
    let changed = new WeakMap<Styles, Styles>()

    function update() {
        change = createStyleChange(theme, mark)
        changed = new WeakMap()
    }

    function getPartOfModule(): Part | undefined {
        const id = starting.at(-1)
        // Styles that a component makes later don't belong to a file
        if (id === undefined) return
        let part = parts.get(id)
        if (!part)
            parts.set(id, (part = { sheets: new Map(), usedAt: 0 }))
        return part
    }

    function changeStyles(
        part: Part | undefined,
        sheet: object,
        styles: Styles,
    ): Styles {
        if (part) {
            part.usedAt = ++clock
            part.sheets.set(sheet, styles)
        }
        if (!change) return styles

        let result = changed.get(styles)
        if (!result) {
            result = createChangedStyles(styles, part?.path, change)
            changed.set(styles, result)
        }
        return result
    }

    const wrap =
        (create: CreateStyles): CreateStyles =>
        definition => {
            const useStyles = create(definition)
            const part = getPartOfModule()
            const sheet = {}
            return (...args) =>
                changeStyles(part, sheet, useStyles(...args))
        }

    /** Lets the changed styles exist once for each theme, as they have no context that changes. */
    const renew =
        <T>(create: (definition: unknown) => (...args: any[]) => T) =>
        (definition: unknown) => {
            let revision = getRevision()
            let read = create(definition)
            return (...args: any[]) => {
                if (revision !== getRevision()) {
                    revision = getRevision()
                    read = create(definition)
                }
                return read(...args)
            }
        }

    return {
        install(module) {
            module.createStyles = wrap(module.createStyles)
            if (module.createLegacyClassComponentStyles)
                module.createLegacyClassComponentStyles = wrap(
                    module.createLegacyClassComponentStyles,
                )
            if (module.createNativeStyleProperties)
                module.createNativeStyleProperties = renew(
                    module.createNativeStyleProperties,
                )
        },

        show(next) {
            theme = next
            update()
        },

        mark(next) {
            mark = next
            update()
        },
        getMark: () => mark,

        getPaths: () =>
            [...parts.values()]
                .filter(({ path, usedAt }) => path && usedAt)
                .sort((a, b) => b.usedAt - a.usedAt)
                .map(({ path }) => path!),

        getDiscordStyles(path) {
            for (const { path: other, sheets } of parts.values())
                if (other === path && sheets.size)
                    return Object.assign({}, ...sheets.values())
        },

        enterModule: id => void starting.push(id),
        leaveModule(id) {
            const at = starting.lastIndexOf(id)
            // Also forgets modules that failed in between
            if (at >= 0) starting.length = at
        },
        nameModule(id, path) {
            const part = parts.get(id)
            if (part) part.path = path
        },
    }
}

type ChangeStyle = (style: Style, key: string, path?: string) => Style

/** Like Discord, this makes each style when something asks for it. */
function createChangedStyles(
    styles: Styles,
    path: string | undefined,
    change: ChangeStyle,
): Styles {
    const result: Styles = {}
    for (const key of Object.keys(styles))
        Object.defineProperty(result, key, {
            configurable: true,
            enumerable: true,
            get() {
                const value = change(styles[key]!, key, path)
                Object.defineProperty(result, key, {
                    enumerable: true,
                    value,
                })
                return value
            },
        })
    return result
}

/** What a theme does with a style, or nothing if it leaves all of them alone. */
function createStyleChange(
    theme: StyleTheme | null,
    mark: Mark | null,
): ChangeStyle | undefined {
    const corners = createCornerChange(theme)
    const { text, layout } = theme ?? { text: undefined, layout: undefined }
    const hasFont = text && (text.family || text.codeFamily || text.scale)

    const findStyleRules = createStyleRules(theme?.styles ?? [])

    const hasTheme =
        corners ||
        hasFont ||
        layout?.spacing !== undefined ||
        layout?.shadows === false ||
        theme?.styles.length
    if (!hasTheme && !mark) return

    return (style, key, path) => {
        if (typeof style !== 'object' || style === null) return style

        const next: Style = {}
        if (corners)
            for (const prop of CornerProps) {
                const value = corners(style[prop])
                if (value !== undefined) next[prop] = value
            }

        if (layout?.spacing !== undefined)
            for (const prop of SpacingProps) {
                const value = style[prop]
                if (typeof value === 'number')
                    next[prop] = round(value * layout.spacing)
            }

        if (layout?.shadows === false) {
            if (style.elevation) next.elevation = 0
            if (style.shadowOpacity) next.shadowOpacity = 0
        }

        if (text && hasFont) {
            Object.assign(next, replaceFont(style.fontFamily, text))
            if (text.scale)
                for (const prop of ['fontSize', 'lineHeight']) {
                    const value = style[prop]
                    if (typeof value === 'number')
                        next[prop] = round(value * text.scale)
                }
        }

        if (path) {
            const rules = findStyleRules(path, key)
            if (rules.length) applyRules(style, next, rules)
            if (mark && mark.path === path && mark.key === key)
                Object.assign(next, MarkStyle)
        }

        return Object.keys(next).length ? { ...style, ...next } : style
    }
}

/** Finds the rules for a style. Discord has thousands of styles, and most have no rule. */
function createStyleRules(rules: readonly StyleRule[]) {
    const patterns = [...new Set(rules.map(({ path }) => path))]
    const files = new Map<
        string,
        { rules: readonly StyleRule[]; ofKey: Map<string, StyleRule[]> }
    >()

    return (path: string, key: string): readonly StyleRule[] => {
        let file = files.get(path)
        if (!file) {
            const fitting = patterns.filter(other => matchesPath(other, path))
            file = {
                rules: fitting.length
                    ? rules.filter(rule => fitting.includes(rule.path))
                    : [],
                ofKey: new Map(),
            }
            files.set(path, file)
        }
        if (!file.rules.length) return file.rules

        let found = file.ofKey.get(key)
        if (!found) {
            found = file.rules.filter(rule => matches(rule.key, key))
            file.ofKey.set(key, found)
        }
        return found
    }
}

function applyRules(style: Style, next: Style, rules: readonly StyleRule[]) {
    // Patterns first, as a name says more
    const sorted = [
        ...rules.filter(({ canAdd }) => !canAdd),
        ...rules.filter(({ canAdd }) => canAdd),
    ]

    const values: Record<string, StyleValue | undefined> = {}
    for (const { prop, canAdd, change } of sorted) {
        const own = style[prop]
        if (own === undefined && !canAdd) continue
        values[prop] = change(own)
    }

    const transform: object[] = []
    for (const [prop, value] of Object.entries(values)) {
        if (!TransformProps.includes(prop)) {
            // "default" also takes back what corners and the others did
            if (value !== undefined) next[prop] = value
            else delete next[prop]
        } else if (value !== undefined)
            transform.push({ [prop]: prop === 'rotate' ? `${value}deg` : value })
    }
    if (transform.length)
        next.transform = [
            ...(Array.isArray(style.transform) ? style.transform : []),
            ...transform,
        ]
}

function createCornerChange(theme: StyleTheme | null) {
    if (!theme?.corners.length) return

    const sizes = new Map<number, number>()
    for (const [name, size] of Object.entries(Corners)) {
        const { change } = mergeRules(
            // "*" would make strange things with the size of a circle
            name === 'round'
                ? theme.corners.filter(({ pattern }) => pattern === name)
                : theme.corners,
            name,
        )
        const value = change?.(size)
        if (value !== undefined) sizes.set(size, value)
    }
    if (!sizes.size) return

    return (value: unknown) => {
        if (typeof value !== 'number') return
        return sizes.get(value >= 999 ? Corners.round! : value)
    }
}

const round = (value: number) => Math.round(value * 100) / 100
