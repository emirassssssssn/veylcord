import { instead } from '@veylcord/patcher'
import { isMuffled, soundsGood } from './devices'
import type { AudioDevice, AudioManager } from './devices'

export interface FixState {
    isInCall: boolean
    /** The call plays like music, without Android's call mode. */
    isOn: boolean
    /** The name of the Bluetooth headphones. */
    headphones?: string
    /** The user chose another output in the call. */
    isOtherChosen: boolean
}

export interface Fix {
    getState(): FixState
    subscribe(listener: () => void): () => void
    /** Reads the outputs again, such as after headphones connect. */
    read(): void
    /** Follows a change of the settings. */
    update(): void
    /** Takes over a call that is already running. */
    join(): void
    stop(): void
}

/** Only while the plugin is on and works, for the settings page. */
export const running: { fix?: Fix } = {}

/** Bluetooth can be gone for a moment, so a call waits before it changes. */
const GoneDelay = 1500
/** In case Discord doesn't tell about a change. */
const ReadInterval = 5000

/**
 * Keeps Android out of call mode while a call plays on Bluetooth headphones.
 *
 * In call mode, Android turns off the channel for music and uses the one for
 * phone calls. That one also has the microphone of the headphones, so without
 * it, Android uses the microphone of the phone.
 */
export function startFix(manager: AudioManager, isAlways: () => boolean): Fix {
    const setCallMode = manager.setCommunicationModeOn.bind(manager)
    const setOutput = manager.setActiveAudioDevice.bind(manager)

    const listeners = new Set<() => void>()
    let state: FixState = { isInCall: false, isOn: false, isOtherChosen: false }

    let isInCall = false
    let isCallMode = false
    let isStopped = false
    let devices: AudioDevice[] = []

    let chosen: AudioDevice | undefined
    /** Headphones that connect later are more important than the choice. */
    let isChoiceOld = false
    /** Discord repeats the last choice when a call starts. */
    let isConnecting = false

    let gone: ReturnType<typeof setTimeout> | undefined
    let reading: ReturnType<typeof setInterval> | undefined

    const isOtherChosen = () => chosen !== undefined && !isChoiceOld

    function shouldFix() {
        if (isOtherChosen()) return false
        if (devices.some(isMuffled)) return true
        return isAlways() && !devices.some(soundsGood)
    }

    function update() {
        clearTimeout(gone)
        gone = undefined
        const needsCallMode = isInCall && !shouldFix()
        if (needsCallMode !== isCallMode) {
            isCallMode = needsCallMode
            setCallMode(needsCallMode)
        }
        show()
    }

    function show() {
        const next: FixState = {
            isInCall,
            isOn: isInCall && !isCallMode,
            headphones: getHeadphones(devices),
            isOtherChosen: isOtherChosen(),
        }
        const keys = Object.keys(next) as (keyof FixState)[]
        if (keys.every(key => next[key] === state[key])) return

        state = next
        for (const listener of [...listeners]) listener()
    }

    /** Back to call mode, with the output that the user chose before. */
    function goBack() {
        update()
        if (isCallMode && chosen) setOutput(chosen)
    }

    function setDevices(next: AudioDevice[]) {
        if (isStopped) return

        const had = devices.some(isMuffled)
        const has = next.some(isMuffled)
        devices = next
        if (had !== has) isChoiceOld = has

        if (isInCall && !isCallMode && !shouldFix()) {
            gone ??= setTimeout(goBack, GoneDelay)
            show()
        } else update()
    }

    function read() {
        // Older versions of Discord had texts in the list
        manager.getAudioDevices().then(
            list =>
                setDevices(list.filter(device => typeof device === 'object')),
            () => {},
        )
    }

    const undoCallMode = instead(
        manager,
        'setCommunicationModeOn',
        ([isOn], original) => {
            isInCall = isOn
            isConnecting = isOn
            Promise.resolve().then(() => {
                isConnecting = false
            })

            // Discord asks again after a lost connection
            if (isCallMode && isOn && !shouldFix()) original(isOn)
            update()

            clearInterval(reading)
            if (!isOn) return
            read()
            reading = setInterval(read, ReadInterval)
        },
    )

    const undoOutput = instead(
        manager,
        'setActiveAudioDevice',
        ([device], original) => {
            if (!isConnecting || !isSame(device, chosen)) {
                chosen = isMuffled(device) ? undefined : device
                isChoiceOld = false
            }
            update()

            // Music goes to the headphones by itself
            if (!state.isOn) original(device)
        },
    )

    read()

    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        read,
        update,
        join() {
            if (isInCall) return
            isInCall = true
            isCallMode = true
            read()
            reading = setInterval(read, ReadInterval)
        },
        stop() {
            isStopped = true
            clearTimeout(gone)
            clearInterval(reading)
            undoCallMode()
            undoOutput()
            if (!state.isOn) return
            setCallMode(true)
            if (chosen) setOutput(chosen)
        },
    }
}

/** The number of a device changes when it connects again. */
const isSame = (device: AudioDevice, other?: AudioDevice) =>
    device.simpleDeviceType === other?.simpleDeviceType &&
    device.deviceName === other.deviceName

const getHeadphones = (devices: AudioDevice[]) => {
    const device = devices.find(isMuffled)
    return device && (device.deviceName || 'Bluetooth headphones')
}
