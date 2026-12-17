import { TurboModuleRegistry } from 'react-native'
import type { TurboModule } from 'react-native'

/** A sound output, like Discord's Android part describes it. */
export interface AudioDevice {
    deviceId: number
    deviceName?: string | null
    /** The number from Android's `AudioDeviceInfo`. */
    deviceType: number
    simpleDeviceType: string
}

/** The part of Discord that picks the sound output of calls. */
export interface AudioManager extends TurboModule {
    getAudioDevices(): Promise<AudioDevice[]>
    setActiveAudioDevice(device: AudioDevice): void
    /** Puts Android into call mode, in which Bluetooth sounds like a phone. */
    setCommunicationModeOn(isOn: boolean): void
}

/** Missing on iOS, and if a new version of Discord works in another way. */
export function findAudioManager(): AudioManager | undefined {
    const manager = TurboModuleRegistry.get<AudioManager>(
        'NativeAudioManagerModule',
    )
    const isKnown =
        typeof manager?.setCommunicationModeOn === 'function' &&
        typeof manager.setActiveAudioDevice === 'function' &&
        typeof manager.getAudioDevices === 'function'
    return isKnown ? manager : undefined
}

/**
 * Hearing aids and LE Audio sound good in calls. Without call mode, Android
 * would send the call to the phone instead.
 */
const GoodTypes = new Set([23, 26, 27, 30])

export const soundsGood = ({ deviceType }: AudioDevice) =>
    GoodTypes.has(deviceType)

/** Headphones that sound muffled in call mode. */
export const isMuffled = (device: AudioDevice) =>
    device.simpleDeviceType === 'BLUETOOTH_HEADSET' && !soundsGood(device)
