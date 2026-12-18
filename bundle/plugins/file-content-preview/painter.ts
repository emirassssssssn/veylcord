import { FileModule } from '@veylcord/discord/native'
import type { CardColors } from './card-colors'
import type { CardLayout } from './card-layout'

/** A picture in the cache of the app. */
export interface Picture {
    uri: string
    /** In pixels. */
    width: number
    height: number
    layout: CardLayout
}

/** A picture that {@link PictureDrawer} has to draw. */
export interface PictureJob {
    id: number
    layout: CardLayout
    colors: CardColors
    /** In pixels. */
    size: { width: number; height: number }
    /** A chat draws it now. */
    start(): void
    /** @returns If this is a picture that can be used. */
    finish(png: string): boolean
    /** Gives up. */
    fail(error?: unknown): void
}

const Folder = 'veylcord-file-previews'

/** In milliseconds. A picture normally needs much less. */
const MaxTime = 6000

/** The start of all pictures of this type. */
const PngStart = 'iVBORw0KGgo'

/**
 * If nothing was drawn. A row of equal pixels needs almost no space, so this
 * picture is much smaller than one with a text.
 */
const isEmpty = (png: string, { width, height }: PictureJob['size']) =>
    png.length < (width * height) / 190 + 1200

async function save(png: string, name: string) {
    const path = await FileModule.writeFile(
        'cache',
        `${Folder}/${name}.png`,
        png,
        'base64',
    )
    return path.startsWith('file:') ? path : `file://${path}`
}

/** Deletes the pictures of the last time. */
async function clearFolder() {
    try {
        await FileModule.clearFolder('cache', Folder)
    } catch {
        // There were none
    }
}

/** Draws pictures one after the other, while a chat is open. */
export function createPainter() {
    const cleared = clearFolder()
    const listeners = new Set<() => void>()
    const jobs: PictureJob[] = []
    /** The one that is on the screen now. */
    let current: PictureJob | undefined
    let watched: PictureJob | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let count = 0

    /** The next one has a limited time, also if no chat draws it. */
    function update() {
        const [job] = jobs
        if (job !== watched) {
            clearTimeout(timer)
            watched = job
            if (job) timer = setTimeout(() => job.fail(), MaxTime)
        }
        for (const listener of [...listeners]) listener()
    }

    function remove(job: PictureJob) {
        const index = jobs.indexOf(job)
        if (index < 0) return false
        jobs.splice(index, 1)
        if (current === job) current = undefined
        update()
        return true
    }

    function draw(layout: CardLayout, colors: CardColors, scale: number) {
        const size = {
            width: Math.round(layout.width * scale),
            height: Math.round(layout.height * scale),
        }
        return new Promise<string>((resolve, reject) => {
            let problem = 'No chat has drawn the picture'
            const job: PictureJob = {
                id: ++count,
                layout,
                colors,
                size,
                start() {
                    current = job
                    problem = 'The picture took too long'
                },
                finish(data) {
                    // Android breaks the text into lines
                    const png = String(data).replace(/\s+/g, '')
                    if (!png.startsWith(PngStart) || isEmpty(png, size)) {
                        problem = `The picture is empty (${png.length} letters for ${size.width} x ${size.height})`
                        return false
                    }
                    if (remove(job)) resolve(png)
                    return true
                },
                fail(error) {
                    if (remove(job)) reject(error ?? new Error(problem))
                },
            }
            // The last message is at the bottom, where the user looks first
            jobs.splice(jobs[0] && jobs[0] === current ? 1 : 0, 0, job)
            update()
        }).then(async (png): Promise<Picture> => {
            await cleared
            const name = `${Date.now().toString(36)}-${++count}`
            return { uri: await save(png, name), ...size, layout }
        })
    }

    return {
        draw,
        getJob: () => jobs[0],
        subscribe(listener: () => void) {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}

export type Painter = ReturnType<typeof createPainter>
