import { Dimensions, PixelRatio } from 'react-native'
import { showSize } from './bars'
import { getCardColors } from './card-colors'
import { layOutCard } from './card-layout'
import { getFileKey, getLanguageId } from './choices'
import { createLanguageHighlighter } from './languages'
import { createPainter } from './painter'
import { createReader } from './reader'
import { getDrawing } from './svg'
import type { CardText, FileStart } from './card-layout'
import type { FileText } from './code-block'
import type { Picture } from './painter'
import type { Storage } from './settings'

export interface CardFile {
    url: string
    fileName: string
}

/** Where a picture is needed. */
export interface Place {
    channelId: string
    messageId: string
}

/** How much of a file a chat downloads, in bytes. */
const StartSize = 16 * 1024

/** How many files can download at the same time. */
const MaxDownloads = 3

/** How many files stay in memory. */
const MaxFiles = 200

/** In milliseconds, before the plugin tries again after a problem. */
const RetryTime = 60_000

/** After as many bad pictures, the text of the next file doesn't wait. */
const MaxProblems = 2

/** The avatar and the space around a message. */
const ChatMargin = 88

/** Computers have larger letters in chats than in lists. */
const ExtraTextSize = 2

/** Runs some things at the same time, and the newest of the others next. */
function createQueue(size: number) {
    const waiting: (() => void)[] = []
    let running = 0

    return async <T>(run: () => Promise<T>) => {
        if (running >= size)
            await new Promise<void>(resolve => waiting.push(resolve))
        running++
        try {
            return await run()
        } finally {
            running--
            waiting.pop()?.()
        }
    }
}

/** Adds something, and forgets the oldest if there are too many. */
function remember<T>(map: Map<string, T>, key: string, value: T) {
    map.delete(key)
    map.set(key, value)
    if (map.size > MaxFiles) map.delete(map.keys().next().value!)
}

async function loadStart(url: string): Promise<FileStart> {
    const reader = createReader(url, StartSize)
    await reader.readMore()
    reader.close()

    const { status, lines, size } = reader.getState()
    if (status !== 'done' && status !== 'waiting' && status !== 'full')
        throw new Error(`The start of a file is missing (${status})`)

    const isWhole = status === 'done'
    // The last line can be cut in the middle
    if (!isWhole && lines.length > 1) lines.pop()
    return {
        lines,
        size,
        part: isWhole || !size ? 1 : Math.min(1, StartSize / size),
    }
}

/** What a message can show of its files now. */
export interface Card {
    picture?: Picture
    /** If the phone can't draw the picture. */
    texts?: FileText[]
}

interface CardEvents {
    /** Some messages have something new to show. */
    onReady(places: Place[]): void
    onPicture(files: CardFile[]): void
    onError(error: unknown, files: CardFile[], hasText: boolean): void
}

/** Makes the pictures for chats, and keeps them. */
export function createCards(
    getSettings: () => Storage,
    { onReady, onPicture, onError }: CardEvents,
) {
    const painter = createPainter()
    const download = createQueue(MaxDownloads)
    const starts = new Map<string, Promise<FileStart>>()
    /** Each one for its files in one look. */
    const pictures = new Map<string, Picture>()
    /** The last picture of the same files, until a new one is there. */
    const latest = new Map<string, Picture>()
    const waiting = new Map<string, Map<string, Place>>()
    const failed = new Map<string, number>()
    /** The texts of files without a picture. */
    const texts = new Map<string, FileText[]>()
    /** How many pictures didn't work, since the last one that did. */
    let problems = 0

    function getStart(url: string) {
        const key = getFileKey(url)
        let start = starts.get(key)
        if (!start) {
            start = download(() => loadStart(url))
            remember(starts, key, start)
            start.catch(() => starts.delete(key))
        }
        return start
    }

    /** What changes how a picture looks. */
    function getLook() {
        const { width, height, fontScale = 1 } = Dimensions.get('window')
        const { wraps, textSize } = getSettings()
        return {
            colors: getCardColors(),
            textSize: Math.round((textSize + ExtraTextSize) * fontScale),
            width: Math.round(
                Math.min(
                    480,
                    Math.max(220, Math.min(width, height) - ChatMargin),
                ),
            ),
            wraps,
        }
    }

    async function create(
        files: CardFile[],
        { colors, textSize, width, wraps }: ReturnType<typeof getLook>,
        onText: (texts: FileText[]) => void,
    ) {
        const starts = await Promise.all(
            files.map(async ({ url, fileName }) => {
                const start = await getStart(url)
                const language = getLanguageId(url, fileName, start.lines[0])
                return { ...start, fileName, language }
            }),
        )
        onText(starts)
        if (!getDrawing())
            throw new Error('This version of Discord has no drawings')

        const layout = layOutCard(
            starts.map(
                ({ fileName, language, ...start }): CardText => ({
                    ...start,
                    name: fileName,
                    about: start.size === undefined ? '' : showSize(start.size),
                    highlight: createLanguageHighlighter(language),
                }),
            ),
            width,
            textSize,
            wraps,
        )
        const scale = Math.min(3, Math.max(2, PixelRatio.get()))
        return painter.draw(layout, colors, scale)
    }

    /** A phone that never draws pictures shouldn't try all the time. */
    const getRetryTime = () =>
        problems > MaxProblems ? RetryTime * 15 : RetryTime

    /** Starts to make a picture, if it isn't there yet. */
    function get(files: CardFile[], place: Place): Card {
        const look = getLook()
        const names = files.map(({ url }) => getFileKey(url)).join('\n')
        const languages = files.map(({ url, fileName }) =>
            getLanguageId(url, fileName),
        )
        const key = JSON.stringify([names, languages, look])

        const picture = pictures.get(key)
        if (picture) return { picture }

        const places = waiting.get(key)
        if (places) places.set(place.messageId, place)
        else if (Date.now() - (failed.get(key) ?? 0) > getRetryTime()) {
            failed.delete(key)
            const needed = new Map([[place.messageId, place]])
            waiting.set(key, needed)
            let found: FileText[] | undefined
            const showText = () => {
                const old = texts.get(names)
                if (
                    !found ||
                    found.every(
                        ({ language }, i) => language === old?.[i]?.language,
                    )
                )
                    return
                remember(texts, names, found)
                onReady([...needed.values()])
            }
            create(files, look, loaded => {
                found = loaded
                if (problems >= MaxProblems) showText()
            }).then(
                picture => {
                    problems = 0
                    waiting.delete(key)
                    texts.delete(names)
                    remember(pictures, key, picture)
                    remember(latest, names, picture)
                    onPicture(files)
                    onReady([...needed.values()])
                },
                error => {
                    // Without a text, it wasn't the picture that failed
                    if (found) problems++
                    waiting.delete(key)
                    failed.set(key, Date.now())
                    onError(error, files, !!found)
                    showText()
                },
            )
        }
        return { picture: latest.get(names), texts: texts.get(names) }
    }

    return { get, painter }
}

export type Cards = ReturnType<typeof createCards>
