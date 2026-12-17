import type { Kind, NumberKind } from './style-props'

/**
 * What the values outside of `style` can be.
 *
 * The code and the pages of the plugin both check with these.
 */

const number = (min: number, max: number): NumberKind => ({
    type: 'number',
    min,
    max,
})
const part = (min: number, max: number): NumberKind => ({
    type: 'number',
    min,
    max,
    isPart: true,
})

const letterSpacing = number(-5, 10)

export const SizeKind = number(-1000, 5000)
export const CornerKind = number(0, 5000)

export const LayoutKinds = {
    spacing: part(0.25, 2),
} as const

/** For all texts at once. */
export const TextKinds = {
    family: { type: 'font' },
    'code-family': { type: 'font' },
    scale: part(0.5, 2),
    'letter-spacing': letterSpacing,
} as const satisfies Record<string, Kind>

/** For one kind of text. */
export const VariantKinds = {
    size: number(4, 100),
    'line-height': number(4, 200),
    'letter-spacing': letterSpacing,
    family: { type: 'font' },
} as const satisfies Record<string, Kind>

export const IconKinds = {
    scale: part(0.1, 5),
    rotate: number(-360, 360),
    opacity: part(0, 1),
} as const

export const ChatKinds = {
    dim: part(0, 1),
    blur: number(0, 100),
} as const
