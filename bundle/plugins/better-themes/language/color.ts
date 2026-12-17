/** `#rrggbb` or `#rrggbbaa`, in lower case. */
export type Hex = string

const HexPattern = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i

/** Reads a color such as `#fa0` or `5865F280`. */
export function parseHex(text: string): Hex | undefined {
    const digits = HexPattern.exec(text.trim())?.[1]?.toLowerCase()
    if (!digits) return

    const long =
        digits.length < 6 ? [...digits].map(c => c + c).join('') : digits
    return `#${long.length === 8 && long.endsWith('ff') ? long.slice(0, 6) : long}`
}

const clamp = (value: number, min = 0, max = 1) =>
    Math.min(max, Math.max(min, value))

const toByte = (value: number) =>
    Math.round(clamp(value) * 255)
        .toString(16)
        .padStart(2, '0')

/** From 0 (invisible) to 1. */
export const getAlpha = (hex: Hex) =>
    hex.length > 7 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1

export function setAlpha(hex: Hex, alpha: number): Hex {
    const byte = toByte(alpha)
    return hex.slice(0, 7) + (byte === 'ff' ? '' : byte)
}

/**
 * A color in OKLab, where the same step in lightness looks the same for every hue.
 *
 * https://bottosson.github.io/posts/oklab/
 */
export interface Oklab {
    /** From 0 (black) to 1 (white). */
    l: number
    a: number
    b: number
}

/** Ignores transparency. */
export function toOklab(hex: Hex): Oklab {
    const [r, g, b] = toLinearRgb(hex)

    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)

    return {
        l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    }
}

/** Screens can't show every color, so this makes it less colorful where needed. */
export function fromOklab({ l, a, b }: Oklab, alpha = 1): Hex {
    const lightness = clamp(l)

    let rgb = toRgb(lightness, a, b)
    if (!isDisplayable(rgb)) {
        let low = 0
        let high = 1
        for (let i = 0; i < 12; i++) {
            const middle = (low + high) / 2
            if (isDisplayable(toRgb(lightness, a * middle, b * middle)))
                low = middle
            else high = middle
        }
        rgb = toRgb(lightness, a * low, b * low)
    }

    const toChannel = (linear: number) =>
        toByte(
            linear <= 0.0031308
                ? linear * 12.92
                : 1.055 * linear ** (1 / 2.4) - 0.055,
        )
    return setAlpha(`#${rgb.map(toChannel).join('')}`, alpha)
}

type Rgb = [r: number, g: number, b: number]

function toLinearRgb(hex: Hex): Rgb {
    const read = (start: number) => {
        const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255
        return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4
    }

    return [read(1), read(3), read(5)]
}

function toRgb(lightness: number, a: number, b: number): Rgb {
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3

    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
}

const isDisplayable = (rgb: Rgb) => rgb.every(c => c > -0.0005 && c < 1.0005)

/** How far apart two colors are in brightness, from 1 to 21 (WCAG). */
export function getContrast(first: Hex, second: Hex): number {
    const getLuminance = (hex: Hex) => {
        const [r, g, b] = toLinearRgb(hex)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const [a, b] = [getLuminance(first), getLuminance(second)]
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** Hue from 0 to 360, the others from 0 to 100. */
export interface Hsla {
    h: number
    s: number
    l: number
    a: number
}

export function toHsla(hex: Hex): Hsla {
    const [r, g, b] = [1, 3, 5].map(
        start => Number.parseInt(hex.slice(start, start + 2), 16) / 255,
    ) as Rgb

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const range = max - min
    const l = (max + min) / 2

    let h = 0
    if (range) {
        if (max === r) h = ((g - b) / range + 6) % 6
        else if (max === g) h = (b - r) / range + 2
        else h = (r - g) / range + 4
    }

    const s = range ? range / (1 - Math.abs(2 * l - 1)) : 0
    return {
        h: Math.round(h * 60) % 360,
        s: Math.round(s * 100),
        l: Math.round(l * 100),
        a: Math.round(getAlpha(hex) * 100),
    }
}

export function fromHsla({ h, s, l, a }: Hsla): Hex {
    const hue = (((h % 360) + 360) % 360) / 30
    const light = clamp(l / 100)
    const strength = clamp(s / 100) * Math.min(light, 1 - light)
    const channel = (n: number) => {
        const k = (n + hue) % 12
        return toByte(light - strength * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
    }
    return setAlpha(`#${channel(0)}${channel(8)}${channel(4)}`, a / 100)
}

export const fromRgb = (r: number, g: number, b: number, alpha = 1): Hex =>
    setAlpha(`#${[r, g, b].map(value => toByte(value / 255)).join('')}`, alpha)

/// CHANGES, each with an amount from 0 to 1

const change = (hex: Hex, edit: (color: Oklab) => Oklab) =>
    fromOklab(edit(toOklab(hex)), getAlpha(hex))

export const lighten = (hex: Hex, amount: number) =>
    change(hex, color => ({ ...color, l: clamp(color.l + amount) }))

export const saturate = (hex: Hex, amount: number) =>
    change(hex, ({ l, a, b }) => {
        const strength = Math.max(0, 1 + amount)
        return { l, a: a * strength, b: b * strength }
    })

/** @param angle In degrees. */
export const turnHue = (hex: Hex, angle: number) =>
    change(hex, ({ l, a, b }) => {
        const turn = (angle * Math.PI) / 180
        return {
            l,
            a: a * Math.cos(turn) - b * Math.sin(turn),
            b: a * Math.sin(turn) + b * Math.cos(turn),
        }
    })

export const invert = (hex: Hex) =>
    change(hex, color => ({ ...color, l: 1 - color.l }))

/** @param amount How much of the second color there is. */
export function mix(first: Hex, second: Hex, amount: number): Hex {
    const part = clamp(amount)
    const [x, y] = [toOklab(first), toOklab(second)]
    const between = (from: number, to: number) => from + (to - from) * part

    return fromOklab(
        {
            l: between(x.l, y.l),
            a: between(x.a, y.a),
            b: between(x.b, y.b),
        },
        between(getAlpha(first), getAlpha(second)),
    )
}

/** What the eye sees when a see-through color lies on another one. */
export function blend(top: Hex, below: Hex): Hex {
    const alpha = getAlpha(top)
    const read = (hex: Hex, start: number) =>
        Number.parseInt(hex.slice(start, start + 2), 16)
    const channel = (start: number) =>
        read(top, start) * alpha + read(below, start) * (1 - alpha)
    return fromRgb(channel(1), channel(3), channel(5))
}

/** The color names of CSS that people use the most. */
export const ColorNames: Readonly<Record<string, Hex>> = {
    transparent: '#00000000',
    black: '#000000',
    white: '#ffffff',
    gray: '#808080',
    grey: '#808080',
    silver: '#c0c0c0',
    red: '#ff0000',
    maroon: '#800000',
    crimson: '#dc143c',
    tomato: '#ff6347',
    coral: '#ff7f50',
    salmon: '#fa8072',
    orange: '#ffa500',
    gold: '#ffd700',
    yellow: '#ffff00',
    khaki: '#f0e68c',
    olive: '#808000',
    lime: '#00ff00',
    green: '#008000',
    teal: '#008080',
    turquoise: '#40e0d0',
    cyan: '#00ffff',
    aqua: '#00ffff',
    skyblue: '#87ceeb',
    blue: '#0000ff',
    navy: '#000080',
    indigo: '#4b0082',
    purple: '#800080',
    violet: '#ee82ee',
    plum: '#dda0dd',
    magenta: '#ff00ff',
    fuchsia: '#ff00ff',
    pink: '#ffc0cb',
    hotpink: '#ff69b4',
    brown: '#a52a2a',
    chocolate: '#d2691e',
    tan: '#d2b48c',
    beige: '#f5f5dc',
    ivory: '#fffff0',
}
