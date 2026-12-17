import Page from '@veylcord/components/Page'
import { Design } from '@veylcord/discord/design'
import { ScrollView } from 'react-native'
import { EmptyLog, formatDuration, sumDays } from './log'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from '.'

export default function Settings({
    api: { jsonStorage },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const { showToast = true, log = EmptyLog } = jsonStorage.use() ?? {}

    const now = new Date()
    const rows = [
        ['Today', formatDuration(sumDays(log, now, 1))],
        ['Last 7 days', formatDuration(sumDays(log, now, 7))],
        ['Last 30 days', formatDuration(sumDays(log, now, 30))],
        ['All time', formatDuration(log.total)],
        ['Longest time', formatDuration(log.longest)],
        ['Times in voice', String(log.count)],
    ]

    return (
        <Page spacing={0}>
            <ScrollView style={{ flex: 1 }}>
                <Design.Stack spacing={24} style={{ paddingBottom: 32 }}>
                    <Design.TableRowGroup
                        description="Only your phone has these numbers. Time in voice counts once you leave. It is lost if Discord closes before that."
                        title="Your time in voice"
                    >
                        {rows.map(([label, text]) => (
                            <Design.TableRow
                                key={label}
                                label={label}
                                trailing={
                                    <Design.TableRow.TrailingText text={text} />
                                }
                            />
                        ))}
                    </Design.TableRowGroup>
                    <Design.TableRowGroup>
                        <Design.TableSwitchRow
                            label="Show the time after leaving"
                            onValueChange={showToast =>
                                jsonStorage.set({ showToast })
                            }
                            value={showToast}
                        />
                        <Design.TableRow
                            label="Start over"
                            onPress={() =>
                                jsonStorage.set(
                                    { showToast, log: EmptyLog },
                                    true,
                                )
                            }
                            variant="danger"
                        />
                    </Design.TableRowGroup>
                </Design.Stack>
            </ScrollView>
        </Page>
    )
}
