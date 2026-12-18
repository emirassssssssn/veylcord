export type Encoding = 'UTF-8' | 'UTF-16 LE' | 'UTF-16 BE' | 'Windows-1254'

/**
 * Letters of the old Turkish encoding that have another number in Unicode.
 * Most others are the same, also in the one for Western Europe.
 */
const Windows1254 = new Map<number, number>([
    ...[
        0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6,
        0x2030, 0x160, 0x2039, 0x152, 0x8d, 0x8e, 0x8f, 0x90, 0x2018, 0x2019,
        0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a,
        0x153, 0x9d, 0x9e, 0x178,
    ].map((code, i): [number, number] => [0x80 + i, code]),
    [0xd0, 0x11e],
    [0xdd, 0x130],
    [0xde, 0x15e],
    [0xf0, 0x11f],
    [0xfd, 0x131],
    [0xfe, 0x15f],
])

/** What stands for a broken letter. */
const Unknown = 0xfffd

/** How much of a file decides if it has text. Git does the same. */
const SampleSize = 8000

/** A function can't take much more at once. */
const MaxCodes = 4096

/** Collects letters, as adding them to a text one by one is slow. */
function createText() {
    let text = ''
    let codes: number[] = []
    const flush = () => {
        text += String.fromCharCode.apply(null, codes)
        codes = []
    }
    return {
        add(code: number) {
            if (codes.push(code) >= MaxCodes) flush()
        },
        /** Much faster for many letters, if each byte is one. */
        addBytes(bytes: Uint8Array) {
            if (bytes.length < 64) {
                for (const byte of bytes) this.add(byte)
                return
            }
            flush()
            for (let at = 0; at < bytes.length; at += MaxCodes)
                text += String.fromCharCode.apply(
                    null,
                    bytes.subarray(at, at + MaxCodes) as unknown as number[],
                )
        },
        finish() {
            flush()
            return text
        },
    }
}

/** Length of a letter in UTF-8 by its first byte. 0 if none starts with it. */
function getLetterSize(byte: number) {
    if (byte < 0x80) return 1
    if (byte < 0xc2 || byte > 0xf4) return 0
    if (byte < 0xe0) return 2
    return byte < 0xf0 ? 3 : 4
}

/** The smallest number for each length. Shorter forms aren't allowed. */
const Smallest = [0, 0, 0x80, 0x800, 0x10000]

function decodeUtf8(bytes: Uint8Array, isLast: boolean) {
    const text = createText()
    let broken = 0
    /** Letters that are longer than one byte. */
    let long = 0
    let at = 0

    while (at < bytes.length) {
        const first = bytes[at]!
        const size = getLetterSize(first)
        if (size === 1) {
            const start = at
            while (at < bytes.length && bytes[at]! < 0x80) at++
            text.addBytes(bytes.subarray(start, at))
            continue
        }

        let code = first & (0xff >> (size + 1))
        let used = 1
        while (used < size && ((bytes[at + used] ?? 0) & 0xc0) === 0x80)
            code = (code << 6) | (bytes[at + used++]! & 0x3f)

        // The rest of the letter is in the next part of the file
        if (!isLast && size && used < size && at + used === bytes.length) break

        const isLetter =
            size > 0 &&
            used === size &&
            code >= Smallest[size]! &&
            code <= 0x10ffff &&
            (code < 0xd800 || code > 0xdfff)
        if (!isLetter) {
            broken++
            text.add(Unknown)
            at++
            continue
        }

        long++
        at += size
        if (code < 0x10000) text.add(code)
        else {
            text.add(0xd7c0 + (code >> 10))
            text.add(0xdc00 + (code & 0x3ff))
        }
    }
    return { text: text.finish(), used: at, broken, long }
}

function decodeUtf16(bytes: Uint8Array, isBigEndian: boolean) {
    const text = createText()
    const used = bytes.length & ~1
    for (let at = 0; at < used; at += 2)
        text.add(
            isBigEndian
                ? (bytes[at]! << 8) | bytes[at + 1]!
                : (bytes[at + 1]! << 8) | bytes[at]!,
        )
    return { text: text.finish(), used }
}

function decodeWindows(bytes: Uint8Array) {
    const text = createText()
    for (const byte of bytes)
        text.add(byte < 0x80 ? byte : (Windows1254.get(byte) ?? byte))
    return text.finish()
}

/** The mark that some programs put at the start of a file. */
function readMark([a, b, c]: Uint8Array): [Encoding, number] | undefined {
    if (a === 0xef && b === 0xbb && c === 0xbf) return ['UTF-8', 3]
    if (a === 0xff && b === 0xfe) return ['UTF-16 LE', 2]
    if (a === 0xfe && b === 0xff) return ['UTF-16 BE', 2]
}

/** Turns a file into text, part by part. */
export function createDecoder() {
    let encoding: Encoding | undefined
    /** It can't be another one than `encoding`. */
    let isSure = false
    /** The start of a letter that goes on in the next part. */
    let rest = new Uint8Array(0)

    function join(bytes: Uint8Array) {
        if (!rest.length) return bytes
        const all = new Uint8Array(rest.length + bytes.length)
        all.set(rest)
        all.set(bytes, rest.length)
        return all
    }

    return {
        getEncoding: (): Encoding => encoding ?? 'UTF-8',
        /** @returns Nothing if the file has something else than text. */
        decode(part: Uint8Array, isLast: boolean): string | undefined {
            let bytes = join(part)

            if (!encoding) {
                const mark = readMark(bytes)
                if (mark) {
                    encoding = mark[0]
                    isSure = true
                    bytes = bytes.subarray(mark[1])
                } else if (bytes.subarray(0, SampleSize).indexOf(0) >= 0) return
                encoding ??= 'UTF-8'
            }

            if (encoding === 'Windows-1254') return decodeWindows(bytes)
            if (encoding !== 'UTF-8') {
                const { text, used } = decodeUtf16(
                    bytes,
                    encoding === 'UTF-16 BE',
                )
                rest = bytes.slice(used)
                return text
            }

            const { text, used, broken, long } = decodeUtf8(bytes, isLast)
            // One broken letter can also be in a good file
            if (!isSure && broken > long) {
                encoding = 'Windows-1254'
                rest = new Uint8Array(0)
                return decodeWindows(bytes)
            }
            isSure ||= long > 0
            rest = bytes.slice(used)
            return text
        },
    }
}
