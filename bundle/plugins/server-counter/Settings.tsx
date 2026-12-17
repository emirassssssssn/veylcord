import Page from '@veylcord/components/Page'
import { Design } from '@veylcord/discord/design'
import { useOwnServerCount, useServerCount } from './servers'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from '.'

export default function Settings({
    api: { jsonStorage },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const settings = jsonStorage.use()
    const rows = [
        ['Servers you are in', useServerCount()],
        ['Servers you own', useOwnServerCount()],
    ] as const

    return (
        <Page>
            <Design.TableRowGroup
                description="Discord lets you join 100 servers, or 200 with Nitro."
                title="Your servers"
            >
                {rows.map(([label, count]) => (
                    <Design.TableRow
                        key={label}
                        label={label}
                        trailing={
                            <Design.TableRow.TrailingText
                                text={String(count)}
                            />
                        }
                    />
                ))}
            </Design.TableRowGroup>
            <Design.TableRowGroup>
                <Design.TableSwitchRow
                    label="Show the word “servers”"
                    onValueChange={withWord => jsonStorage.set({ withWord })}
                    subLabel="If this is off, only the number is above the list."
                    value={settings?.withWord ?? true}
                />
            </Design.TableRowGroup>
        </Page>
    )
}
