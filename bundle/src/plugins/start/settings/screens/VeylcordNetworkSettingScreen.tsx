import { styles } from '@veylcord/components/_'
import Page from '@veylcord/components/Page'
import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { ToastActionCreators } from '@veylcord/discord/actions'
import { Design } from '@veylcord/discord/design'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import { lookupGeneratedIconComponent } from '@veylcord/utils/discord'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView } from 'react-native'
import {
    getNetworkReport,
    getNetworkReportText,
    recheckNetwork,
    setNetworkEngineEnabled,
    setSecureDnsAllowed,
} from '../network'
import type {
    NetworkCheck,
    NetworkEngineStatus,
    NetworkProxyStatus,
    NetworkReport,
} from '../network'

const { Stack, TableRow, TableRowGroup, TableSwitchRow, Text } = Design

const CopyIcon = lookupGeneratedIconComponent('CopyIcon')
const ErrorIcon = lookupGeneratedIconComponent('CircleErrorIcon')

const PollIntervalMs = 1000

const StatusLabels: Record<NetworkEngineStatus, string> = {
    initializing: 'Initializing',
    active: 'Active',
    disabled: 'Disabled',
    'permission-required': 'Permission Required',
    'connection-failed': 'Connection Failed',
    'unsupported-network': 'Unsupported Network',
}

const ProxyLabels: Record<NetworkProxyStatus, string> = {
    on: 'On',
    off: 'Off',
    replaced: 'Another one is in use',
    failed: 'Could not start',
}

export default function VeylcordNetworkSettingScreen() {
    const { report, error, run } = useNetworkReport()

    if (!report)
        return (
            <Page>
                <Text variant="text-md/medium">
                    {error ?? 'Loading diagnostics...'}
                </Text>
            </Page>
        )

    const enabled = report.consent === 'granted'

    return (
        <Page spacing={0}>
            <ScrollView style={styles.flex}>
                <Stack spacing={16} style={{ paddingBottom: 32 }}>
                    <TableRowGroup title="Engine">
                        <TableRow
                            label={StatusLabels[report.status]}
                            subLabel={report.reason}
                        />
                        <TableSwitchRow
                            label="Connect on networks that block Discord"
                            subLabel="Changes how the start of Discord's connections is sent, only where the direct way is blocked. Other apps are not affected."
                            value={enabled}
                            onValueChange={value =>
                                run(setNetworkEngineEnabled(value))
                            }
                        />
                        <TableSwitchRow
                            label="Allow secure DNS"
                            subLabel="Looks up Discord's servers at Cloudflare, Google, or AdGuard when the network gives wrong addresses."
                            disabled={!enabled}
                            value={report.secureDnsAllowed}
                            onValueChange={value =>
                                run(setSecureDnsAllowed(value))
                            }
                        />
                    </TableRowGroup>
                    <TableRowGroup title="Connection">
                        <CheckRow
                            label="DNS resolution"
                            check={report.lookup}
                        />
                        <CheckRow label="Discord API" check={report.api} />
                        <CheckRow
                            label="Gateway WebSocket"
                            check={report.gateway}
                        />
                        <CheckRow label="Media (CDN)" check={report.cdn} />
                        <InfoRow
                            label="Last check"
                            value={formatTime(report.checkedAt)}
                        />
                        <InfoRow
                            label="Last successful connection"
                            value={formatTime(report.lastSuccessAt)}
                        />
                    </TableRowGroup>
                    <TableRowGroup title="Details">
                        <InfoRow
                            label="Network"
                            value={report.network ?? 'None'}
                        />
                        <InfoRow
                            label="Method"
                            subLabel={
                                report.alternatives.length
                                    ? `Also works here: ${report.alternatives.join(', ')}`
                                    : undefined
                            }
                            value={report.strategy}
                        />
                        <InfoRow
                            label="DNS"
                            value={report.dnsServer ?? 'System'}
                        />
                        <InfoRow
                            label="First connection"
                            subLabel="From the start until a server answered"
                            value={formatDuration(report.firstConnectionMs)}
                        />
                        <InfoRow
                            label="First check"
                            subLabel="Discord only waits for it if nothing is known yet"
                            value={formatDuration(report.initDurationMs)}
                        />
                        <InfoRow
                            label="App proxy"
                            subLabel="Brings Discord's connections to the engine, inside the app"
                            value={ProxyLabels[report.proxy]}
                        />
                        <InfoRow
                            label="Connections"
                            subLabel={`Since Discord started. ${report.proxiedConnections} came through the proxy, ${report.retriedConnections} needed another method.`}
                            value={`${report.connections} seen, ${report.adjustedConnections} adjusted, ${report.failedConnections} failed`}
                        />
                    </TableRowGroup>
                    <TableRowGroup hasIcons title="Actions">
                        <TableRow
                            icon={<TableRowAssetIcon name="RefreshIcon" />}
                            label="Check again"
                            disabled={report.status === 'initializing'}
                            onPress={() => run(recheckNetwork())}
                        />
                        <TableRow
                            icon={<TableRowAssetIcon name="CopyIcon" />}
                            label="Copy diagnostics"
                            subLabel="Contains no hosts, addresses, or account data."
                            onPress={() => run(copyReport())}
                        />
                    </TableRowGroup>
                    <TableRowGroup title="Log">
                        {[...report.log].reverse().map((entry, index) => (
                            <TableRow
                                // biome-ignore lint/suspicious/noArrayIndexKey: entries have no identity
                                key={index}
                                label={entry.message}
                                labelLineClamp={4}
                                subLabel={formatTime(entry.time)}
                            />
                        ))}
                    </TableRowGroup>
                </Stack>
            </ScrollView>
        </Page>
    )
}

/** Polls the report while the screen is mounted. */
function useNetworkReport() {
    const [report, setReport] = useState<NetworkReport | null>(null)
    const [error, setError] = useState<string | null>(null)

    const refresh = useCallback(async () => {
        try {
            const next = await getNetworkReport()
            setReport(next)
            setError(next ? null : 'The network engine is not running.')
        } catch (e) {
            setReport(null)
            setError(e instanceof Error ? e.message : String(e))
        }
    }, [])

    useEffect(() => {
        refresh()
        const id = setInterval(refresh, PollIntervalMs)
        return () => clearInterval(id)
    }, [refresh])

    const run = useCallback(
        async (action: Promise<unknown>) => {
            try {
                await action
            } catch (e) {
                ToastActionCreators.open('VEYLCORD_NETWORK_ERROR', {
                    text: e instanceof Error ? e.message : String(e),
                    icon: ErrorIcon,
                })
            }
            refresh()
        },
        [refresh],
    )

    return { report, error, run }
}

function CheckRow({
    label,
    check,
}: {
    label: string
    check: NetworkCheck | null
}) {
    return (
        <InfoRow
            label={label}
            subLabel={check?.detail}
            value={
                check
                    ? `${check.ok ? 'OK' : 'Failed'}, ${check.durationMs} ms`
                    : 'Not checked'
            }
        />
    )
}

function InfoRow({
    label,
    subLabel,
    value,
}: {
    label: string
    subLabel?: string
    value: string
}) {
    return (
        <TableRow
            label={label}
            subLabel={subLabel}
            trailing={
                <Text variant="text-sm/medium" color="text-muted">
                    {value}
                </Text>
            }
        />
    )
}

function formatDuration(duration: number | null) {
    return duration === null ? 'None yet' : `${duration} ms`
}

function formatTime(time: number | null) {
    return time === null ? 'None yet' : new Date(time).toLocaleTimeString()
}

async function copyReport() {
    const text = await getNetworkReportText()
    if (text === null) return

    Clipboard.setString(text)
    ToastActionCreators.open('VEYLCORD_NETWORK_COPIED', {
        text: 'Copied to clipboard',
        icon: CopyIcon,
    })
}
