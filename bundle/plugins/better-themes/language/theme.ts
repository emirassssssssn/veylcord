import { isPattern, matches } from './match'
import type { Hex } from './color'
import type { Picture, Value } from './evaluate'
import type { Base } from './palette'
import type { StyleValue } from './style-props'
import type { Problem } from './syntax'

/** What a theme changes, ready to use. */
export interface CompiledTheme {
    info: ThemeInfo
    /** The theme of Discord that the colors are for. */
    base: Base
    /** Colors by the names that Discord uses in its code. */
    semantic: Record<string, Hex>
    raw: Record<string, Hex>
    sizes: NumberRule[]
    corners: NumberRule[]
    text: {
        family?: string
        codeFamily?: string
        scale?: number
        letterSpacing?: number
        rules: TextRule[]
    }
    layout: { spacing?: number; shadows?: boolean }
    icons: IconRule[]
    styles: StyleRule[]
    chat: ChatRule
    /** Sites that the theme loads pictures from. */
    hosts: string[]
    problems: Problem[]
    /**
     * Works out a single value with the variables and colors of the theme.
     *
     * @param own What Discord has there.
     * @returns Neither a value nor a mistake for `default`.
     */
    read(text: string, own?: unknown): { value?: Value; mistake?: string }
}

export interface ThemeInfo {
    name?: string
    author?: string
    description?: string
    version?: string
    /** Without one, the theme follows the one that is chosen in Discord. */
    base?: Base
}

/** Works out a value from the one that Discord has. `undefined` keeps Discord's. */
export type Change<T> = (own: unknown) => T | undefined

export interface NumberRule {
    pattern: string
    change: Change<number>
}

export interface TextRule {
    pattern: string
    size?: Change<number>
    lineHeight?: Change<number>
    letterSpacing?: Change<number>
    family?: Change<string>
    uppercase?: Change<boolean>
}

export interface IconRule {
    pattern: string
    image?: Change<Picture>
    /** `none` shows a picture with its own colors. */
    color?: Change<Hex | 'none'>
    scale?: Change<number>
    rotate?: Change<number>
    opacity?: Change<number>
    flip?: Change<boolean>
    hidden?: Change<boolean>
}

export interface StyleRule {
    path: string
    key: string
    prop: string
    /** A pattern only changes what is there. A name can also add something. */
    canAdd: boolean
    change: Change<StyleValue>
}

export interface ChatRule {
    image?: string
    /** How much the color of the chat covers the picture, from 0 to 1. */
    dim?: number
    blur?: number
    fit?: 'cover' | 'contain' | 'stretch' | 'center' | 'repeat'
}

export interface CompileOptions {
    /** For a theme that doesn't say which one it needs. */
    base?: Base
    /** For somebody who wants to fix mistakes. Takes longer. */
    known?: KnownNames
}

/** Names that Discord has, to find mistakes. Those that are missing here aren't checked. */
export interface KnownNames {
    sizes?: ReadonlySet<string>
    texts?: ReadonlySet<string>
    icons?: ReadonlySet<string>
    /** Only those that were on the screen already. */
    paths?: readonly string[]
}

/** The rules for a name. Patterns come first, so the last one says the most. */
export const findRules = <T extends { pattern: string }>(
    rules: readonly T[],
    name: string,
): T[] => [
    ...rules.filter(
        ({ pattern }) => isPattern(pattern) && matches(pattern, name),
    ),
    ...rules.filter(({ pattern }) => pattern === name),
]

/**
 * Icons with two colors have a picture for each, such as
 * `CircleCheckIcon-primary` and `CircleCheckIcon-secondary`.
 *
 * @returns The icon that a picture is a part of.
 */
export const getLayeredIcon = (name: string) =>
    /^(.+Icon)-(?:primary|secondary|tertiary)$/.exec(name)?.[1]

/** All values for a name in one rule, where a later one replaces an earlier one. */
export const mergeRules = <T extends { pattern: string }>(
    rules: readonly T[],
    name: string,
): Partial<T> => Object.assign({}, ...findRules(rules, name))
