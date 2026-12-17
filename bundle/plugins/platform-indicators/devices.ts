import { Stores } from '@veylcord/discord/flux'
import { useCallback, useMemo, useSyncExternalStore } from 'react'

interface PlatformInfo {
    name: string
    /** A picture of Discord. */
    icon: string
}

/** In the order on the screen, with the names from Discord's servers. */
export const Platforms = {
    desktop: { name: 'Desktop', icon: 'ScreenIcon' },
    mobile: { name: 'Mobile', icon: 'MobilePhoneIcon' },
    web: { name: 'Web', icon: 'GlobeEarthIcon' },
    embedded: { name: 'Console', icon: 'GameControllerIcon' },
    vr: { name: 'VR', icon: 'VrHeadsetIcon' },
} satisfies Record<string, PlatformInfo>

const Statuses = {
    online: { name: 'online', rank: 3 },
    dnd: { name: 'do not disturb', rank: 2 },
    idle: { name: 'idle', rank: 1 },
}

export type Platform = keyof typeof Platforms
export type Status = keyof typeof Statuses

/** Where a user is online. */
export interface Device {
    platform: Platform
    status: Status
}

/** Such as `{ desktop: 'online', mobile: 'idle' }`. */
type ClientStatus = Record<string, string | undefined>

interface ChangingStore {
    addReactChangeListener(listener: () => void): void
    removeReactChangeListener(listener: () => void): void
}

interface UsedStores {
    PresenceStore?: ChangingStore & {
        getClientStatus?(userId: string): ClientStatus | undefined
    }
    /** The devices of the user. */
    SessionsStore?: ChangingStore & {
        getSessions?(): Record<
            string,
            { status: string; clientInfo?: { client?: string } }
        >
    }
    UserStore?: {
        getCurrentUser(): { id: string } | undefined
        getUser(userId: string): { bot?: boolean } | undefined
    }
}

const getStores = () => Stores as UsedStores

const isStatus = (status?: string): status is Status =>
    status !== undefined && Object.hasOwn(Statuses, status)

export const isCurrentUser = (userId: string) =>
    getStores().UserStore?.getCurrentUser()?.id === userId

/** Discord leaves the user out of `PresenceStore`. */
function getOwnStatus() {
    const own: ClientStatus = {}
    const sessions = getStores().SessionsStore?.getSessions?.() ?? {}

    for (const { status, clientInfo } of Object.values(sessions)) {
        const client = clientInfo?.client
        if (!client || !isStatus(status)) continue

        const other = own[client]
        if (!isStatus(other) || Statuses[status].rank > Statuses[other].rank)
            own[client] = status
    }
    return own
}

/** Bots are online without a device. */
export function getDevices(userId: string): Device[] {
    const { PresenceStore, UserStore } = getStores()
    if (UserStore?.getUser(userId)?.bot) return []

    const clients = isCurrentUser(userId)
        ? getOwnStatus()
        : PresenceStore?.getClientStatus?.(userId)
    if (!clients) return []

    return (Object.keys(Platforms) as Platform[]).flatMap(platform => {
        const status = clients[platform]
        return isStatus(status) ? [{ platform, status }] : []
    })
}

/** The devices of a user, and again after every change. */
export function useDevices(userId: string): Device[] {
    const subscribe = useCallback(
        (listener: () => void) => {
            const { PresenceStore, SessionsStore } = getStores()
            const store = isCurrentUser(userId) ? SessionsStore : PresenceStore
            store?.addReactChangeListener(listener)
            return () => store?.removeReactChangeListener(listener)
        },
        [userId],
    )

    // A text, as React compares it after every change of any user
    const key = useSyncExternalStore(subscribe, () =>
        JSON.stringify(getDevices(userId)),
    )
    return useMemo(() => JSON.parse(key), [key])
}

/** The device that the user most likely looks at. */
export const getMainDevice = (devices: Device[]): Device | undefined =>
    devices.reduce<Device | undefined>(
        (main, device) =>
            main && Statuses[main.status].rank >= Statuses[device.status].rank
                ? main
                : device,
        undefined,
    )

/** Such as `Desktop (online), Mobile (idle)`. */
export const describeDevices = (devices: Device[]) =>
    devices
        .map(
            ({ platform, status }) =>
                `${Platforms[platform].name} (${Statuses[status].name})`,
        )
        .join(', ')
