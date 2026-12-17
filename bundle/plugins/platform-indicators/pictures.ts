import type { Platform } from './devices'

/**
 * Small pictures for chats, which Android draws. It can't color them, so every
 * picture is a PNG file with 16 shades of one color, and only that color is
 * written here. The other parts of the file stay as they are.
 *
 * The length of all three parts can be divided by 3, so that they can be put
 * together as base64.
 */

/** The start of the file: 72 by 72 pixels, 4 bits for each. */
const Start = 'iVBORw0KGgoAAAANSUhEUgAAAEgAAABIBAMAAACnw650'

/** The rest of the file: how visible the shades are, and the shape. */
const Shapes: Record<Platform, string[]> = {
    desktop: [
        'AAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAAAMRJREFUeNpjYBj+gGXuf6zglgNC',
        'DdP+/zjAHwO4Ir//OMETuEHvcSv6BzOK+z8ecACqyB+foq9QRfPxKfoFVXQfn6J/UEX/',
        '8QKBUUWjikYVDWpFRGXz9fgU/Sal6OHBp+gCVBEznuLwvwERBetXeOnLfB6Xmr+IIpqB',
        'dR12Na8DUOoEQayA9nUR03mk+gQX4EGEH27A////xxGsiAOesP5NxKmoHxH/P3EqQk6h',
        'lCmaj1n1YgJJhKKFuL3HCEuSAsOjDQYAE+QmjXnGN4cAAAAASUVORK5CYII=',
    ],
    mobile: [
        'AAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAAAOhJREFUeNpjYBgo4Hn/PxL4uwSb',
        'Gu3/aOAwphqW9+iK/jlgKNL7jwEeYyjaj6noD4Zt/7GAADRFnECxQmQBMaAbF6Ap4v3/',
        '/zuqSP7//w/QFPH///+RkAhI6AOqCN+oolFFo4pGFY0qwq2IqIL1G6pIPFZF/xKQBVjf',
        'Y1X0//87JADiY1WEDoaSou8CDAyMeQQUFYA4bAQUCYB5lCjihYqDo4YVykGvXrmg4s9A',
        'nDgoZwOuKv/fu3fvcVX5DOcxg+kvRgvDDlPRZyIaNJi2MTDYoKu5jK0BFYVi1r+t2Jti',
        'jIJIQIAmrT0AskOykx+GAR4AAAAASUVORK5CYII=',
    ],
    web: [
        'AAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAAAplJREFUeNrFlktrFEEQx3tWE1ZZ',
        '1r0ICSxkLoJKYvbkQTDZTxAfX2AH/ACKX8AHePHiil5ExEUIeEoET54M5CIezKogeHF9',
        '4UGE0airMeu0Pf2aevSsJ7EOmWbzo7q66l/VLcT/tH2Xn6TZp7snxyA7b0lrL4+XMftT',
        '6S27GGYOSGR3QsyUJHaVMxMDCmU8rtuS2a8GYWaJF/33GWZ2kM229EmzFoIWyE5bYjr/',
        'vEeOUgL9FOIodTVHY/4uRJQf5S2ANij0VP04qb6/iwPuYqdv5z931KLnoQ5lhia/fqUs',
        'Ysk+b/5xWoXu9qtS5gcIo2vX84R5FIMDfQ2W7QXIzaIqoFlVELMNk5zvFwdC2oRQlLqg',
        '6gi6h2p6Rco3enEMQQmCZnSFWNwxgna7yAelceukZ/xw7zAUqZ9atkKFrFtE1g9NlCoD',
        '227H61T6+fG6JrbhrJcatY5JSk3Kb5FR3RqHVGH6JpeboqmhHodUol4b6IswrgKe9kj5',
        '2X+aJTFpFw4yrh7fsHaWQPbTxMI7g7erG3lEG0EFzxioZiVKXMVe2n2bTMFdJSiZVd35',
        'zJXtknNmpQo8EtxVFxU4l0qDu7JQaqSSi85Mx8qAQU50uXyt+qHae1i+Hd9HNQD1cSPU',
        '3fFQBw5xS1X97EBKXm7A5qxIuCpslGjXVvWrfnbgpI/ixaLH5v1sxM0sP4DRU8yqiZRN',
        'zx6YHXY2HmS3UAwHq72SloIj1ubV6bsyCO9mx28SGtdg2ItD+s5xhSiZH/oCWg/MvTZs',
        'ryV/6dbJPURdZRcIlLVxp865okLoOWnnaNVMw0sLYy5qMckqkiV8NExTKPjEOIKZ+yWP',
        'FfiguVb27Nm74piPJ8a8oA7ffKUK9uDU3x5jUeMfvvT+AEHShFJvj4EzAAAAAElFTkSu',
        'QmCC',
    ],
    embedded: [
        'AAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAAAghJREFUeNrtlr1Lw0AYxq9pbYNY',
        'CS6KoFbcpQhuxXZzEgKCi4OdnUQEwaVxcNClHZ3UTXGwdXFs/wQ/RpfiIAhKK1pLbZuc',
        'l9zl7r2miaODfZbcx695733vuUsRGuj/aG7B25K1eHSL8evOLEJjy2WMzYvVXiK8R4he',
        'mecZyESruK/MLIBOsY++BTOEfSVeFfeHnji04Q81OVSxu+3EijxvHWxi3HUZxRkrIaUu',
        'QdcILWGcZFDMXWJRepHmZGQwaMQZ1Hsq0bKnqviOQem+0Jc9VcQNBuX6Qk0KtURy7QRt',
        'ggTbpBuq8/Sc1FiiIEGSl0oeGnUArD5I8BmF8uRBnRClC5KglzXSeLwSu6eCcCEarqOh',
        'sBu44EwM25agkVFKbKu7oSVRS6tGYp/U2IQBrEGrOYo9ddJZAFvvDjTjhbIA+gC7YkM8',
        '/zMyPM3aDWi5kpsa0ScZzku2yzHPaylhEx1NSG7gK7HgWbqswz1k5vUX3eFqMGS5JgiU',
        'xo9BgJLMKYHKBJ9xUf7ob9AWP3WsPMe7jg5hxoYMWdygkaoMqaL7IG6jKV8oCe5HMVqQ',
        'oBa8IXM+0D2E4hIkFq5DKCKtiRezI9/aRVhMBdoRaN4dT0A/GTIUk/yUhh2gCjwIqqeS',
        'Uj0L4CdmohdSnM9Nl10Ak3Zn3/vdUtkdTLVef9vu93UbL1s3g38Bf6Ef84grbSwdfcAA',
        'AAAASUVORK5CYII=',
    ],
    vr: [
        'AAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAAAf9JREFUeNrtVM0uBEEQ7pllN/7n',
        'AZA5SIT4SwQnbDyAeAMSNxeSTRw48AASCUcJ4sBxeQKcuIjgvBnEUbKE+JndmdLd1TM9',
        '3T0k7vudvq76urqrq7oIqaGGf6Nu5aoMHOHzUT5d0yMUQredpukFDQemJlvWRbBkiPYM',
        'DfiOpmmEFJxooiIzXkyJvVbXKltXVE2O2baUXJllXRFNUsudum+cmt4VyzVAVbumdQoQ',
        'yKU9PEp3nev5tlNjYdjFRf01f2G6sneST2Pzlwtm+GKNp/tJ2QD4yVCL3PHFy4pv8kC3',
        'egBuQtSCHhaqCSnNth9UUQ49Z5S2Ih3igarJ42z0vFDahhQf5lbJD2v+Gouq/K0CVxGd',
        'aqIKsYxAWNCEyGfBtUCifaTom5BZPRDZNCNllh3ydyQ/re33zOxM6NmFaSJPE4FraizQ',
        'RXORq7sQsXopErU+llVdV3/QPaUNSN9kE30KOoie/bgBo/Qy2BGJ5EJ+2+m4oSiaow6K',
        '2+kJk9golejiQ7YsnjdLWal0KdNeE6Ho2aGH5+Wi/o7BTqkMsQ4O8hmPVdpmN7pRRPz2',
        'lfmxMjwS0gFhYaQY31liIpok+fj/RHeWyIgZ5idmVWjMzT50PDLeifzWLOemHIFZ/LqO',
        'KbJ3Ze+x877dtO6xFsqBGBhZLzx0fpn2lmOyGmr4B34AxthKrse1P6sAAAAASUVORK5C',
        'YII=',
    ],
}

const Shades = 16

const toBytes = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
]

/** The checksum that PNG files have after every part. */
function getChecksum(bytes: number[]) {
    let sum = -1
    for (const byte of bytes) {
        sum ^= byte
        for (let bit = 0; bit < 8; bit++)
            sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0)
    }
    return ~sum
}

const Letters =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** Only for a length that can be divided by 3. */
function encode(bytes: number[]) {
    let text = ''
    for (let i = 0; i < bytes.length; i += 3) {
        const group = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!
        for (const shift of [18, 12, 6, 0])
            text += Letters[(group >>> shift) & 63]
    }
    return text
}

const known = new Map<string, string>()

/** The address of a picture. The color is a number like `0xffdc4247`. */
export function getPicture(platform: Platform, color: number) {
    const key = `${platform} ${color}`
    let picture = known.get(key)
    if (picture) return picture

    const [, ...rgb] = toBytes(color)
    const palette = [
        ...[...'PLTE'].map(letter => letter.charCodeAt(0)),
        ...Array.from({ length: Shades }, () => rgb).flat(),
    ]
    const colors = encode([
        ...toBytes(Shades * 3),
        ...palette,
        ...toBytes(getChecksum(palette)),
    ])

    picture = `data:image/png;base64,${Start}${colors}${Shapes[platform].join('')}`
    known.set(key, picture)
    return picture
}
