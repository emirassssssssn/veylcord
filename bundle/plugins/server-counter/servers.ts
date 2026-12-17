import { Stores } from '@veylcord/discord/flux'
import { useSyncExternalStore } from 'react'

interface Server {
    ownerId: string
    /** Missing in a server that the user only looks at. */
    joinedAt?: unknown
}

interface UsedStores {
    GuildStore?: {
        getGuildsArray(): Server[]
        addReactChangeListener(onChange: () => void): void
        removeReactChangeListener(onChange: () => void): void
    }
    UserStore?: { getCurrentUser(): { id: string } | undefined }
}

const getStores = () => Stores as UsedStores

function subscribe(onChange: () => void) {
    const store = getStores().GuildStore
    store?.addReactChangeListener(onChange)
    return () => store?.removeReactChangeListener(onChange)
}

const getServers = () =>
    getStores()
        .GuildStore?.getGuildsArray()
        .filter(({ joinedAt }) => joinedAt) ?? []

/** The number of servers that the user is in. */
export const useServerCount = () =>
    useSyncExternalStore(subscribe, () => getServers().length)

/** The number of servers that belong to the user. */
export const useOwnServerCount = () =>
    useSyncExternalStore(subscribe, () => {
        const userId = getStores().UserStore?.getCurrentUser()?.id
        return getServers().filter(({ ownerId }) => ownerId === userId).length
    })
