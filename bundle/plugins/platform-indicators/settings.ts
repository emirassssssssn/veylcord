export const Places = {
    lists: {
        label: 'Lists',
        subLabel: 'Friends, members of a server, and private messages.',
    },
    header: {
        label: 'Open private message',
        subLabel: 'At the top, next to the name.',
    },
    profiles: {
        label: 'Profiles',
        subLabel: 'After the badges. Tap it to see the names of the devices.',
    },
    chat: {
        label: 'Chat',
        subLabel:
            'Next to the name, if the user has no role icon. It shows one device, and changes when Discord draws the message again.',
    },
}

export type Place = keyof typeof Places

export interface Storage extends Record<Place, boolean> {
    /** The user's own devices too. */
    own: boolean
    /** Green, yellow, and red. */
    withColors: boolean
}

export const Defaults: Storage = {
    lists: true,
    header: true,
    profiles: true,
    chat: true,
    own: true,
    withColors: true,
}
