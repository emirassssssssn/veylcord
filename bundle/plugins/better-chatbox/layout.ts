export type Side = 'left' | 'right'

/** The buttons next to the text box, from left to right. */
export interface Layout {
    left: string[]
    right: string[]
    /** Buttons that would show up by themselves, but shouldn't. */
    hidden: string[]
}

/** Buttons that Discord always has. */
export const DiscordButtons = ['plus', 'gift', 'emoji'] as const

export const DefaultLayout: Layout = {
    left: ['plus'],
    right: ['gift', 'emoji'],
    hidden: [],
}

/** A button that is there right now. */
export interface Present {
    id: string
    /** Where it was made for. */
    home: Side
}

export const copyLayout = ({ left, right, hidden }: Layout): Layout => ({
    left: [...left],
    right: [...right],
    hidden: [...hidden],
})

/** Takes a button out of every list. */
export function takeOut(layout: Layout, id: string): Layout {
    const without = (ids: string[]) => ids.filter(other => other !== id)
    return {
        left: without(layout.left),
        right: without(layout.right),
        hidden: without(layout.hidden),
    }
}

export function hide(layout: Layout, id: string): Layout {
    const next = takeOut(layout, id)
    next.hidden.push(id)
    return next
}

/** Puts a button next to the text box. */
export function place(layout: Layout, id: string, side: Side): Layout {
    const next = takeOut(layout, id)
    if (side === 'left') next.left.push(id)
    else next.right.unshift(id)
    return next
}

export function findSide({ left, right }: Layout, id: string) {
    if (left.includes(id)) return 'left'
    if (right.includes(id)) return 'right'
}

/**
 * Moves a button by one place. At the text box, it goes to the other side of it.
 *
 * @param step -1 for left, 1 for right.
 */
export function move(layout: Layout, id: string, step: -1 | 1): Layout {
    const side = findSide(layout, id)
    if (!side) return layout

    const next = copyLayout(layout)
    const ids = next[side]
    const index = ids.indexOf(id)
    const other = ids[index + step]

    if (other !== undefined) {
        ids[index] = other
        ids[index + step] = id
        return next
    }

    if (side === 'left' && step === 1) return place(layout, id, 'right')
    if (side === 'right' && step === -1) return place(layout, id, 'left')
    return layout
}

/** Whether {@link move} would change something. */
export const canMove = (layout: Layout, id: string, step: -1 | 1) =>
    move(layout, id, step) !== layout

/**
 * The buttons to draw, and where.
 *
 * A button that the layout doesn't know, such as one of a new plugin, goes where it was made for.
 */
export function arrange(
    layout: Layout,
    present: readonly Present[],
): Record<Side, string[]> {
    const ids = new Set(present.map(({ id }) => id))
    const { left, right } = settle(layout, present)
    const isThere = (id: string) => ids.has(id)
    return { left: left.filter(isThere), right: right.filter(isThere) }
}

const isSame = (a: string[], b: string[]) =>
    a.length === b.length && a.every((id, i) => id === b[i])

/** Whether the layout is the one that Discord has anyway. */
export const isDefaultLayout = (layout: Layout) =>
    isSame(layout.left, DefaultLayout.left) &&
    isSame(layout.right, DefaultLayout.right) &&
    layout.hidden.length === 0

/** Every button in a list only once, as a saved file could have anything. */
export function readLayout(saved: unknown): Layout | null {
    if (typeof saved !== 'object' || saved === null) return null

    const seen = new Set<string>()
    const read = (ids: unknown) => {
        const list: string[] = []
        if (Array.isArray(ids))
            for (const id of ids) {
                if (typeof id !== 'string' || seen.has(id)) continue
                seen.add(id)
                list.push(id)
            }
        return list
    }

    const { left, right, hidden } = saved as Partial<Layout>
    const layout = {
        left: read(left),
        right: read(right),
        hidden: read(hidden),
    }
    return isDefaultLayout(layout) ? null : layout
}

/** Gives every button that is there a place, so it can be moved. */
export function settle(layout: Layout, present: readonly Present[]): Layout {
    const known = new Set([...layout.left, ...layout.right, ...layout.hidden])
    const next = copyLayout(layout)
    for (const { id, home } of present) {
        if (known.has(id)) continue
        known.add(id)
        if (home === 'left') next.left.push(id)
        else next.right.unshift(id)
    }
    return next
}
