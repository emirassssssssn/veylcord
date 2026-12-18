import { createDecoder } from './decode'

export type Status =
    | 'loading'
    /** There is more, which is only downloaded if it's needed. */
    | 'waiting'
    | 'done'
    /** There is more, but the preview doesn't go on. */
    | 'full'
    | 'failed'
    | 'not-text'

export interface FileState {
    status: Status
    /** Always the same list, which gets longer. */
    lines: string[]
    /** In bytes. Unknown before the first part is there. */
    size?: number
    encoding: string
    /** Why it failed. */
    problem?: string
}

export interface Reader {
    getState(): FileState
    subscribe(listener: () => void): () => void
    /** Downloads the next part, if there is one. */
    readMore(): Promise<void>
    /** Downloads everything up to the limits. */
    readAll(): Promise<void>
    close(): void
}

/** The first part is small, so that the text is there soon. */
const FirstSize = 64 * 1024
const NextSize = 256 * 1024
export const Limits = { bytes: 4 * 1024 * 1024, lines: 100_000 }

// Written as texts, as these characters can't be seen
const Escape = '\\u001b'
/** Characters that aren't letters. Tabs and the ends of lines can stay. */
const Hidden =
    '\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f' +
    '\\u007f-\\u009f\\u2028\\u2029'

/** Colors in logs of terminals. */
const Colors = new RegExp(`${Escape}\\[[0-9;?]*[A-Za-z]`, 'g')
const UnfinishedColor = new RegExp(`${Escape}(\\[[0-9;?]*)?$`)
const Controls = new RegExp(`[${Hidden}]`, 'g')
const LineEnd = /\r\n|\n|\r/

/** What the errors of Discord's server mean. */
const Problems: Record<number, string> = {
    403: 'The link to this file is too old. Open the chat again, and try once more.',
    404: 'This file is not on Discord anymore.',
}

/** Adds text to lines, also if it ends in the middle of one. */
export function createLines() {
    const lines = ['']
    let held = ''
    let endsWithReturn = false

    return {
        lines,
        add(text: string, isLast: boolean) {
            let next = held + text
            held = ''

            // Windows ends lines with two characters, which can be apart here
            if (endsWithReturn && next.startsWith('\n')) next = next.slice(1)
            if (text) endsWithReturn = text.endsWith('\r')

            const unfinished = isLast ? null : UnfinishedColor.exec(next)
            if (unfinished) {
                held = unfinished[0]
                next = next.slice(0, unfinished.index)
            }

            const added = next
                .replace(Colors, '')
                .replace(Controls, '\ufffd')
                .split(LineEnd)
            lines[lines.length - 1] += added[0]!
            for (let i = 1; i < added.length; i++) lines.push(added[i]!)

            // The end of the last line doesn't start a new one
            if (isLast && lines.length > 1 && !lines.at(-1)) lines.pop()
        },
    }
}

/**
 * Downloads a file from Discord, and turns it into lines.
 *
 * @param firstSize The size of the first part, in bytes.
 */
export function createReader(url: string, firstSize = FirstSize): Reader {
    const listeners = new Set<() => void>()
    const controller = new AbortController()
    const decoder = createDecoder()
    const { lines, add } = createLines()

    let state: FileState = { status: 'waiting', lines, encoding: 'UTF-8' }
    /** In bytes. */
    let position = 0
    let reading: Promise<void> | undefined

    function setState(change: Partial<FileState>) {
        if (controller.signal.aborted) return
        state = { ...state, problem: undefined, ...change }
        for (const listener of [...listeners]) listener()
    }

    const fail = (problem: string) => setState({ status: 'failed', problem })

    /** @returns Nothing if Discord's server doesn't send the file. */
    async function download() {
        const length = position ? NextSize : firstSize
        const response = await fetch(url, {
            headers: { Range: `bytes=${position}-${position + length - 1}` },
            signal: controller.signal,
        })
        // There is nothing at this place, so the file ended before it
        if (response.status === 416)
            return { bytes: new Uint8Array(0), isLast: true, size: position }
        if (!response.ok) {
            const { status } = response
            fail(Problems[status] ?? `Discord answered with error ${status}.`)
            return
        }

        const bytes = new Uint8Array(await response.arrayBuffer())
        // Some servers always send the whole file
        if (response.status !== 206)
            return {
                bytes: bytes.subarray(position, Limits.bytes),
                isLast: bytes.length <= Limits.bytes,
                size: bytes.length,
            }

        const end = position + bytes.length
        const total = /\/(\d+)$/.exec(
            response.headers.get('content-range') ?? '',
        )
        if (!total) return { bytes, isLast: bytes.length < length }
        const size = Number(total[1])
        return { bytes, isLast: !bytes.length || end >= size, size }
    }

    async function read() {
        setState({ status: 'loading' })
        try {
            const part = await download()
            if (controller.signal.aborted || !part) return

            const { bytes, isLast, size } = part
            const text = decoder.decode(bytes, isLast)
            if (text === undefined) {
                setState({ status: 'not-text', size })
                return
            }

            position += bytes.length
            add(text, isLast)
            const isFull =
                position >= Limits.bytes || lines.length >= Limits.lines
            setState({
                status: isLast ? 'done' : isFull ? 'full' : 'waiting',
                size: size ?? (isLast ? position : undefined),
                encoding: decoder.getEncoding(),
            })
        } catch {
            fail('Check your internet connection.')
        }
    }

    const canRead = () =>
        !controller.signal.aborted &&
        (state.status === 'waiting' || state.status === 'failed')

    function readMore() {
        if (reading) return reading
        if (!canRead()) return Promise.resolve()

        reading = read().finally(() => {
            reading = undefined
        })
        return reading
    }

    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
        readMore,
        async readAll() {
            do await readMore()
            while (state.status === 'waiting' && canRead())
        },
        close: () => controller.abort(),
    }
}
