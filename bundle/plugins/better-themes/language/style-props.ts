import { fail } from './evaluate'
import { suggest } from './match'
import type { Value } from './evaluate'
import type { Span } from './syntax'

/**
 * The style properties that a theme can change, and what they can be.
 *
 * React Native doesn't check its styles, and a wrong value can close the whole app.
 * So nothing gets into a style that isn't in here.
 */

export type StyleValue = string | number

export interface NumberKind {
    type: 'number'
    min: number
    max: number
    /** Written as `50%`, and used as 0.5. */
    isPart?: boolean
}

export type Kind =
    | { type: 'color' }
    | NumberKind
    /** A number, a part of the space around it, or also `auto`. */
    | { type: 'size'; min: number; max: number; hasAuto?: boolean }
    | { type: 'word'; words: readonly string[] }
    | { type: 'font' }

const MaxSize = 5000

const color: Kind = { type: 'color' }
const numbers = (min: number, max: number): Kind => ({
    type: 'number',
    min,
    max,
})
const size = (min: number, hasAuto = false): Kind => ({
    type: 'size',
    min,
    max: MaxSize,
    hasAuto,
})
const words = (...list: string[]): Kind => ({ type: 'word', words: list })

const each = (names: readonly string[], kind: Kind): Record<string, Kind> =>
    Object.fromEntries(names.map(name => [name, kind]))

const withSides = (start: string, end = '') =>
    ['Top', 'Bottom', 'Left', 'Right', 'Start', 'End'].map(
        side => start + side + end,
    )

const spaces = (name: string) => [
    name,
    `${name}Horizontal`,
    `${name}Vertical`,
    ...withSides(name),
]

export const CornerProps: readonly string[] = [
    'borderRadius',
    'borderTopLeftRadius',
    'borderTopRightRadius',
    'borderBottomLeftRadius',
    'borderBottomRightRadius',
    'borderTopStartRadius',
    'borderTopEndRadius',
    'borderBottomStartRadius',
    'borderBottomEndRadius',
]

export const SpacingProps: readonly string[] = [
    ...spaces('margin'),
    ...spaces('padding'),
    'gap',
    'rowGap',
    'columnGap',
]

/** These become one `transform`. */
export const TransformProps: readonly string[] = [
    'translateX',
    'translateY',
    'rotate',
    'scale',
    'scaleX',
    'scaleY',
]

const part: Kind = { type: 'number', min: 0, max: 1, isPart: true }

export const StyleProps: Readonly<Record<string, Kind>> = {
    ...each(
        [
            'color',
            'backgroundColor',
            'borderColor',
            ...withSides('border', 'Color'),
            'tintColor',
            'shadowColor',
            'textShadowColor',
            'textDecorationColor',
        ],
        color,
    ),
    opacity: part,

    ...each(CornerProps, numbers(0, MaxSize)),
    ...each(['borderWidth', ...withSides('border', 'Width')], numbers(0, 50)),
    borderStyle: words('solid', 'dashed', 'dotted'),

    ...each(
        ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'],
        size(0, true),
    ),
    ...each(spaces('margin'), size(-MaxSize, true)),
    ...each(spaces('padding'), size(0)),
    ...each(['top', 'bottom', 'left', 'right', 'start', 'end'], size(-MaxSize)),
    ...each(['gap', 'rowGap', 'columnGap'], numbers(0, MaxSize)),
    aspectRatio: numbers(0.01, 100),

    ...each(['flex', 'flexGrow', 'flexShrink'], numbers(0, 100)),
    flexBasis: size(0, true),
    flexDirection: words('row', 'column', 'row-reverse', 'column-reverse'),
    flexWrap: words('wrap', 'nowrap', 'wrap-reverse'),
    justifyContent: words(
        'flex-start',
        'flex-end',
        'center',
        'space-between',
        'space-around',
        'space-evenly',
    ),
    alignItems: words(
        'flex-start',
        'flex-end',
        'center',
        'stretch',
        'baseline',
    ),
    alignSelf: words(
        'auto',
        'flex-start',
        'flex-end',
        'center',
        'stretch',
        'baseline',
    ),
    position: words('relative', 'absolute'),
    display: words('flex', 'none'),
    overflow: words('visible', 'hidden'),
    zIndex: numbers(-1000, 1000),

    elevation: numbers(0, 50),
    shadowOpacity: part,
    shadowRadius: numbers(0, 100),
    textShadowRadius: numbers(0, 100),

    fontFamily: { type: 'font' },
    fontSize: numbers(4, 100),
    lineHeight: numbers(4, 200),
    letterSpacing: numbers(-5, 30),
    fontStyle: words('normal', 'italic'),
    fontWeight: words(
        'normal',
        'bold',
        ...[100, 200, 300, 400, 500, 600, 700, 800, 900].map(String),
    ),
    textAlign: words('auto', 'left', 'right', 'center', 'justify'),
    textAlignVertical: words('auto', 'top', 'bottom', 'center'),
    textTransform: words('none', 'uppercase', 'lowercase', 'capitalize'),
    textDecorationLine: words('none', 'underline', 'line-through'),
    resizeMode: words('cover', 'contain', 'stretch', 'center', 'repeat'),

    ...each(['scale', 'scaleX', 'scaleY'], {
        type: 'number',
        min: 0,
        max: 10,
        isPart: true,
    }),
    rotate: numbers(-360, 360),
    ...each(['translateX', 'translateY'], numbers(-MaxSize, MaxSize)),
}

/** `background-color` is the same as `backgroundColor`. */
export const toPropName = (name: string) =>
    name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

const list = (words: readonly string[]) =>
    words.length > 1
        ? `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`
        : `${words[0]}`

/** Numbers that are easy to read, without a long tail of digits. */
const tidy = (value: number) => Math.round(value * 1000) / 1000

export function readNumber(
    value: Value,
    { min, max, isPart }: { min: number; max: number; isPart?: boolean },
    span: Span,
): number {
    if (value.type !== 'number')
        return fail(`This needs a number${isPart ? ', such as 50%' : ''}`, span)
    if (value.unit && !isPart)
        return fail('This needs a number without %', span)

    const result = value.unit ? value.value / 100 : value.value
    if (!(result >= min && result <= max))
        fail(
            isPart
                ? `This can be from ${min * 100}% to ${max * 100}%`
                : `This can be from ${min} to ${max}`,
            span,
        )
    return tidy(result)
}

export function readWord(
    value: Value,
    words: readonly string[],
    span: Span,
): string {
    const text =
        value.type === 'text'
            ? value.text
            : value.type === 'number'
              ? `${value.value}`
              : ''
    return words.includes(text)
        ? text
        : fail(`This can be ${list(words)}${suggest(text, words)}`, span)
}

/** Android uses its normal font for a name that it doesn't know. */
export function readFont(value: Value, span: Span): string {
    if (value.type !== 'text' || !/^[\w ,.-]{1,80}$/.test(value.text))
        return fail('This needs the name of a font, such as serif', span)
    return value.text
}

/** @throws ValueError if the property can't have this value. */
export function readStyleValue(
    kind: Kind,
    value: Value,
    span: Span,
): StyleValue {
    switch (kind.type) {
        case 'color':
            return value.type === 'color'
                ? value.hex
                : fail('This needs a color, such as #5865f2', span)
        case 'number':
            return readNumber(value, kind, span)
        case 'size':
            if (value.type === 'text' && value.text === 'auto' && kind.hasAuto)
                return 'auto'
            if (value.type === 'number' && value.unit) {
                if (Math.abs(value.value) > 1000 || value.value < kind.min)
                    fail('This can be up to 1000%', span)
                return `${tidy(value.value)}%`
            }
            return readNumber(value, kind, span)
        case 'word':
            return readWord(value, kind.words, span)
        case 'font':
            return readFont(value, span)
    }
}

/** What `own()` is for the value that a style has now. */
export function toOwnValue(value: unknown): Value | undefined {
    if (typeof value === 'number') return { type: 'number', value, unit: '' }
    if (typeof value !== 'string') return
    if (/^#([\da-f]{6}|[\da-f]{8})$/i.test(value))
        return { type: 'color', hex: value.toLowerCase() }

    const percent = /^(-?[\d.]+)%$/.exec(value)
    return percent
        ? { type: 'number', value: Number(percent[1]), unit: '%' }
        : { type: 'text', text: value, isWord: true }
}
