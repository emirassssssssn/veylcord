import { ToastActionCreators } from '@veylcord/discord/actions'
import { addCall, EmptyLog, formatDuration } from './log'
import Settings from './Settings'
import { watchVoice } from './voice'
import type { Log } from './log'

export interface Storage {
    showToast: boolean
    log: Log
}

const ToastKey = 'VOICE_TIMER'

/** Joining by mistake doesn't count. */
const MinMilliseconds = 5000

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: { load: true, default: { showToast: true, log: EmptyLog } },
    start({ cleanup, jsonStorage }) {
        let start: Date | undefined

        function finish() {
            if (!start) return

            const [from, end] = [start, new Date()]
            start = undefined
            if (end.getTime() - from.getTime() < MinMilliseconds) return

            const { showToast = true, log = EmptyLog } = jsonStorage.cache ?? {}
            // Replaces all of it, as a merge would keep old days
            jsonStorage.set({ showToast, log: addCall(log, from, end) }, true)

            if (!showToast) return
            const seconds = Math.round((end.getTime() - from.getTime()) / 1000)
            setTimeout(() =>
                ToastActionCreators.open(ToastKey, {
                    text: `You were in voice for ${formatDuration(seconds)}`,
                }),
            )
        }

        cleanup(
            watchVoice(isInVoice => {
                if (isInVoice) start ??= new Date()
                else finish()
            }),
            finish,
        )
    },
    SettingsComponent: Settings,
})
