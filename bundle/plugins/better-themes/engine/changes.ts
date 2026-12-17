import { startTransition, useEffect, useState } from 'react'

/** Tells the parts of this plugin, and through them Discord, that the look changed. */

const listeners = new Set<() => void>()
/** Never the same twice, as Discord keeps the styles that it made for a number. */
let revision = 0

export const getRevision = () => revision

export function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

export function announceChange() {
    revision++
    // Before something is on the screen, React doesn't have to be there
    if (!listeners.size) return

    // Everything in Discord is drawn again. This way it happens in small pieces,
    // and a tap or a letter that somebody types doesn't have to wait for it
    startTransition(() => {
        for (const listener of [...listeners]) listener()
    })
}

/** Draws a component of Discord again after a change. */
export function useRevision() {
    const [shown, setShown] = useState(getRevision)
    useEffect(() => {
        const update = () => setShown(getRevision())
        // There could have been a change since this was drawn
        update()
        return subscribe(update)
    }, [])
    return shown
}
