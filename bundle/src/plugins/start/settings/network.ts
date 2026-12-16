import { callNativeMethod } from '@veylcord/modules/native'

export type NetworkEngineStatus =
    | 'initializing'
    | 'active'
    | 'disabled'
    | 'permission-required'
    | 'connection-failed'
    | 'unsupported-network'

/** Whether Discord's connections go through the proxy inside the app. */
export type NetworkProxyStatus = 'on' | 'off' | 'replaced' | 'failed'

export interface NetworkCheck {
    ok: boolean
    durationMs: number
    /** What answered, or why the check failed. */
    detail?: string
}

export interface NetworkLogEntry {
    time: number
    level: 'info' | 'warn'
    message: string
}

export interface NetworkReport {
    status: NetworkEngineStatus
    reason: string
    /** Whether the user allowed the engine to help. */
    consent: 'unasked' | 'granted' | 'denied'
    secureDnsAllowed: boolean
    strategy: string
    /** Other methods that got through on this network, the best first. */
    alternatives: string[]
    /** DNS-over-HTTPS server in use, or `null` while the system looks up addresses. */
    dnsServer: string | null
    network: string | null
    startedAt: number | null
    /** Time from the start to the first result of a check. */
    initDurationMs: number | null
    /** Time from the start until Discord's first connection got an answer. */
    firstConnectionMs: number | null
    checkedAt: number | null
    /** Checks are `null` when they did not run. */
    lookup: NetworkCheck | null
    api: NetworkCheck | null
    gateway: NetworkCheck | null
    cdn: NetworkCheck | null
    lastSuccessAt: number | null
    proxy: NetworkProxyStatus
    connections: number
    /** Connections that came through the proxy, which covers more than the hooks on Java's sockets. */
    proxiedConnections: number
    adjustedConnections: number
    /** Connections that only worked with another method than the one in use. */
    retriedConnections: number
    failedConnections: number
    log: NetworkLogEntry[]
}

/** Returns the state of the loader's network engine, or `null` if it is not running. Android only. */
export function getNetworkReport() {
    return callNativeMethod('veylcord.network.getReport', [])
}

/** Returns the report as text to share. Contains no hosts or addresses. */
export function getNetworkReportText() {
    return callNativeMethod('veylcord.network.getReportText', [])
}

export function setNetworkEngineEnabled(enabled: boolean) {
    return callNativeMethod('veylcord.network.setEnabled', [enabled])
}

export function setSecureDnsAllowed(allowed: boolean) {
    return callNativeMethod('veylcord.network.setSecureDns', [allowed])
}

/** Checks the network again. The result shows up in {@link getNetworkReport}. */
export function recheckNetwork() {
    return callNativeMethod('veylcord.network.recheck', [])
}

declare module '@veylcord/modules/native' {
    interface NativeMethods {
        'veylcord.network.getReport': [[], NetworkReport | null]
        'veylcord.network.getReportText': [[], string | null]
        'veylcord.network.setEnabled': [[enabled: boolean], null]
        'veylcord.network.setSecureDns': [[allowed: boolean], null]
        'veylcord.network.recheck': [[], null]
    }
}
