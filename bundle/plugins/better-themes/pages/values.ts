import { getVariables } from '../language/edit'
import { ValueError } from '../language/evaluate'
import { readStyleValue } from '../language/style-props'
import type { Kind, StyleValue } from '../language/style-props'
import type { CompiledTheme } from '../language/theme'

/** Works out what somebody types for a value, without any drawing. */

export interface ValueInfo {
    kind: Kind
    /** What Discord has there. */
    own?: unknown
    /** Words that only this value knows, such as `none` for the color of an icon. */
    words?: readonly string[]
}

export interface CheckedValue {
    /** Nothing for words like `default`, which say something else than a value. */
    result?: StyleValue
    mistake?: string
}

const NoSpan = { start: 0, end: 0 }

export function checkValue(
    theme: CompiledTheme,
    text: string,
    { kind, own, words }: ValueInfo,
): CheckedValue {
    if (!text.trim()) return { mistake: 'There is no value yet' }
    if (words?.includes(text.trim())) return {}

    const { mistake, value } = theme.read(text, own)
    if (mistake) return { mistake }
    if (!value) return {}
    try {
        return { result: readStyleValue(kind, value, NoSpan) }
    } catch (e) {
        if (e instanceof ValueError) return { mistake: e.message }
        throw e
    }
}

export interface Range {
    min: number
    max: number
    step: number
    unit: '' | '%'
}

/** The numbers that a slider can reach. The text field allows all others too. */
export function getRange(kind: Kind, current: number): Range | undefined {
    if (kind.type !== 'number' && kind.type !== 'size') return
    if (kind.type === 'number' && kind.isPart)
        return {
            min: Math.round(kind.min * 100),
            max: Math.round(Math.min(kind.max, 3) * 100),
            step: 1,
            unit: '%',
        }

    const { min, max } = kind
    // Such as the space between letters, where each bit counts
    if (max - min <= 20) return { min, max, step: 0.5, unit: '' }

    const reach = Math.min(max, Math.max(24, Math.ceil(Math.abs(current) * 2)))
    return {
        min: current < 0 ? Math.max(min, -reach) : Math.max(min, 0),
        max: reach,
        step: 1,
        unit: '',
    }
}

/** What a slider shows for a value, in its own unit. */
export const toSliderValue = (value: StyleValue | undefined, range: Range) =>
    typeof value === 'number' ? (range.unit ? value * 100 : value) : undefined

const tidy = (value: number) => `${Math.round(value * 10) / 10}`

export const fromSliderValue = (value: number, { unit }: Range) =>
    `${tidy(value)}${unit}`

/** How a value looks in a list. */
export function showValue(value: unknown, kind?: Kind): string {
    if (typeof value === 'number')
        return kind?.type === 'number' && kind.isPart
            ? `${tidy(value * 100)}%`
            : value > 1e6
              ? 'round'
              : tidy(value)
    if (typeof value === 'string') return value
    return value === undefined || value === null ? '-' : 'a value'
}

/** The colors that the theme gave a name, as they are easy to use again. */
export function getVariableColors(code: string, theme: CompiledTheme) {
    return Object.keys(getVariables(code)).flatMap(name => {
        const { value } = theme.read(`$${name}`)
        return value?.type === 'color'
            ? [{ name: `$${name}`, color: value.hex }]
            : []
    })
}

/** Fonts that Android has, and those that Discord brings along. */
export const Fonts: readonly { name: string; about: string }[] = [
    { name: 'sans-serif', about: 'The normal font of the phone' },
    { name: 'sans-serif-medium', about: 'A bit bolder' },
    { name: 'sans-serif-light', about: 'Thin letters' },
    { name: 'sans-serif-condensed', about: 'Narrow, so more fits in a line' },
    { name: 'sans-serif-smallcaps', about: 'Small letters look like big ones' },
    { name: 'serif', about: 'Like in a book' },
    { name: 'monospace', about: 'Each letter is as wide as the others' },
    { name: 'serif-monospace', about: 'Like a typewriter' },
    { name: 'casual', about: 'Like written with a pen' },
    { name: 'cursive', about: 'Like handwriting' },
]
