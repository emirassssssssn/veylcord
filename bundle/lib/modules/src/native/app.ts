import { callNativeMethodSync } from '@veylcord/modules/native'

export function reloadApp() {
    callNativeMethodSync('veylcord.app.reload', [])
}

declare module '@veylcord/modules/native' {
    interface NativeMethods {
        'veylcord.app.reload': [[], null]
    }
}
