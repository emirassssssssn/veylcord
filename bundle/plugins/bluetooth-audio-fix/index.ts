import { ToastActionCreators } from '@veylcord/discord/actions'
import { getStore } from '@veylcord/discord/flux'
import { findAudioManager } from './devices'
import { running, startFix } from './fix'
import Settings from './Settings'

export interface Storage {
    /** In every call, also if there are no Bluetooth headphones. */
    isAlways: boolean
    showMessage: boolean
}

interface ChangingStore {
    addChangeListener(listener: () => void): void
    removeChangeListener(listener: () => void): void
}

interface RTCConnectionStore {
    isDisconnected(): boolean
}

const ToastKey = 'BLUETOOTH_AUDIO_FIX'

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: {
        load: true,
        default: { isAlways: false, showMessage: true },
    },
    start({ cleanup, jsonStorage, logger }) {
        const manager = findAudioManager()
        if (!manager) {
            logger.error('Discord has no audio manager that this plugin knows')
            return
        }

        const fix = startFix(
            manager,
            () => jsonStorage.cache?.isAlways ?? false,
        )
        running.fix = fix

        let wasOn = false
        function showMessage() {
            const { isOn } = fix.getState()
            const isNew = isOn && !wasOn
            wasOn = isOn
            if (!isNew || !(jsonStorage.cache?.showMessage ?? true)) return

            // Discord is in the middle of telling its stores about the call
            setTimeout(() => {
                try {
                    ToastActionCreators.open(ToastKey, {
                        text: 'Clear sound is on. Speak into your phone.',
                    })
                } catch (error) {
                    // A call has to go on without the message
                    logger.error('Failed to show the message', error)
                }
            })
        }

        cleanup(
            fix.subscribe(showMessage),
            jsonStorage.subscribe(fix.update),
            getStore<ChangingStore>('AudioManagerStore', store => {
                store.addChangeListener(fix.read)
                cleanup(() => store.removeChangeListener(fix.read))
            }),
            getStore<RTCConnectionStore>('RTCConnectionStore', store => {
                if (!store.isDisconnected()) fix.join()
            }),
            () => {
                running.fix = undefined
                fix.stop()
            },
        )
    },
    SettingsComponent: Settings,
})
