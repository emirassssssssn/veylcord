import {
    callNativeMethod,
    callNativeMethodSync,
} from '@veylcord/modules/native'

export function readFile(path: string) {
    return callNativeMethod('veylcord.fs.read', [path])
}

export function writeFile(path: string, data: string) {
    return callNativeMethod('veylcord.fs.write', [path, data])
}

export function exists(path: string) {
    return callNativeMethod('veylcord.fs.exists', [path])
}

export function rm(path: string) {
    return callNativeMethod('veylcord.fs.delete', [path])
}

export function existsSync(path: string) {
    return callNativeMethodSync('veylcord.fs.exists', [path])
}

export function readFileSync(path: string) {
    return callNativeMethodSync('veylcord.fs.read', [path])
}

export function writeFileSync(path: string, data: string) {
    return callNativeMethodSync('veylcord.fs.write', [path, data])
}

export function rmSync(path: string) {
    return callNativeMethodSync('veylcord.fs.delete', [path])
}

export function deleteFileSync(path: string) {
    return callNativeMethodSync('veylcord.fs.delete', [path])
}

export function getConstants() {
    return callNativeMethodSync('veylcord.fs.getConstants', [])
}

declare module '@veylcord/modules/native' {
    export interface NativeMethods {
        'veylcord.fs.getConstants': [
            [],
            {
                data: string
                files: string
                cache: string
            },
        ]
        'veylcord.fs.read': [[path: string], string]
        'veylcord.fs.write': [[path: string, data: string], void]
        'veylcord.fs.exists': [[path: string], boolean]
        'veylcord.fs.delete': [[path: string], boolean]
    }
}
