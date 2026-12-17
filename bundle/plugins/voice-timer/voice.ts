import { getStore } from '@veylcord/discord/flux'

interface SelectedChannelStore {
    getVoiceChannelId(): string | null | undefined
}

/** Runs the callback now and after every change, with whether the user is in voice. */
export function watchVoice(onChange: (isInVoice: boolean) => void): () => void {
    let stop: (() => void) | undefined

    const cancel = getStore<SelectedChannelStore>(
        'SelectedChannelStore',
        store => {
            const check = () => onChange(Boolean(store.getVoiceChannelId()))

            store.addChangeListener(check)
            stop = () => store.removeChangeListener(check)
            check()
        },
    )

    return () => {
        cancel()
        stop?.()
    }
}
