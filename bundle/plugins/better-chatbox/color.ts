const HexPattern = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i

/** Reads a color such as `#fa0` or `5865F280`. Returns `#rrggbb` or `#rrggbbaa`. */
export function parseHex(text: string): string | undefined {
    const digits = HexPattern.exec(text.trim())?.[1]?.toLowerCase()
    if (!digits) return

    const long =
        digits.length < 6 ? [...digits].map(c => c + c).join('') : digits
    return `#${long.endsWith('ff') && long.length === 8 ? long.slice(0, 6) : long}`
}

/** From 0 (invisible) to 1. */
export const getOpacity = (hex: string) =>
    hex.length > 7 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1

/** Hue from 0 to 360, the others from 0 to 100. */
export interface Hsla {
    h: number
    s: number
    l: number
    a: number
}

export function toHsla(hex: string): Hsla {
    const [r, g, b] = [1, 3, 5].map(
        start => Number.parseInt(hex.slice(start, start + 2), 16) / 255,
    ) as [number, number, number]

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
        a: Math.round(getOpacity(hex) * 100),
    }
}

export function fromHsla({ h, s, l, a }: Hsla): string {
    const light = l / 100
    const strength = (s / 100) * Math.min(light, 1 - light)
    const channel = (n: number) => {
        const k = (n + h / 30) % 12
        const value = light - strength * Math.max(-1, Math.min(k - 3, 9 - k, 1))
        return toHexByte(value)
    }

    const alpha = a >= 100 ? '' : toHexByte(a / 100)
    return `#${channel(0)}${channel(8)}${channel(4)}${alpha}`
}

const toHexByte = (value: number) =>
    Math.round(value * 255)
        .toString(16)
        .padStart(2, '0')
