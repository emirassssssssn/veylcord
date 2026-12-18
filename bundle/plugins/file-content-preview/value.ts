import { useSyncExternalStore } from 'react'

export interface Value<T> {
    get(): T
    set(value: T): void
    subscribe(listener: () => void): () => void
}

/** Something that the title bar and the page below both use. */
export function createValue<T>(value: T): Value<T> {
    const listeners = new Set<() => void>()
    return {
        get: () => value,
        set(next) {
            value = next
            for (const listener of [...listeners]) listener()
        },
        subscribe(listener) {
            listeners.add(listener)
            return () => {
                listeners.delete(listener)
            }
        },
    }
}

export const useValue = <T>({ subscribe, get }: Value<T>) =>
    useSyncExternalStore(subscribe, get)
