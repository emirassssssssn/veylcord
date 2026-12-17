import { getPackagerAssets } from '@veylcord/assets'
import { useEffect, useSyncExternalStore } from 'react'

/** The pictures that are part of Discord, for lists and to find mistakes. */

/** Discord has many others, such as animations and texts. */
const PictureTypes: readonly string[] = ['png', 'webp', 'jpg']

/** Between two steps, the phone has time for taps and for drawing. */
const StepTime = 8

let names: ReadonlySet<string> | undefined
let isLoading = false
const listeners = new Set<() => void>()

/** Nothing until something called {@link loadIconNames}. */
export const getIconNames = () => names

/** Discord has thousands of pictures, and each is a module that has to start. */
export function loadIconNames() {
    if (names || isLoading) return
    isLoading = true

    const found = new Set<string>()
    const assets = getPackagerAssets()

    function takeNext(): boolean {
        try {
            const { done, value } = assets.next()
            if (value && PictureTypes.includes(value.type)) found.add(value.name)
            return !done
        } catch (e) {
            // The list is better with a few missing than not there at all
            console.error('Better Themes', e)
            return false
        }
    }

    function step() {
        const end = Date.now() + StepTime
        while (takeNext())
            if (Date.now() >= end) {
                setTimeout(step)
                return
            }

        names = new Set([...found].sort())
        isLoading = false
        for (const listener of [...listeners]) listener()
    }
    // The page should be there before this starts
    setTimeout(step, 50)
}

function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

/** @returns Nothing while it loads. */
export function useIconNames() {
    useEffect(loadIconNames, [])
    return useSyncExternalStore(subscribe, getIconNames)
}
