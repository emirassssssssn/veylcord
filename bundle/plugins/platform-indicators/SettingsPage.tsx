import Page from '@veylcord/components/Page'
import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { Design } from '@veylcord/discord/design'
import { ScrollView } from 'react-native'
import { Platforms } from './devices'
import { Defaults, Places } from './settings'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Place, Storage } from './settings'

export default function SettingsPage({
    api: { jsonStorage },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const settings = { ...Defaults, ...jsonStorage.use() }

    return (
        <Page spacing={0}>
            <ScrollView style={{ flex: 1 }}>
                <Design.Stack spacing={24} style={{ paddingBottom: 32 }}>
                    <Design.TableRowGroup title="Where to show the platforms">
                        {(Object.keys(Places) as Place[]).map(place => (
                            <Design.TableSwitchRow
                                key={place}
                                label={Places[place].label}
                                onValueChange={isOn =>
                                    jsonStorage.set({ [place]: isOn })
                                }
                                subLabel={Places[place].subLabel}
                                value={settings[place]}
                            />
                        ))}
                    </Design.TableRowGroup>
                    <Design.TableRowGroup>
                        <Design.TableSwitchRow
                            label="Colors of the status"
                            onValueChange={withColors =>
                                jsonStorage.set({ withColors })
                            }
                            subLabel="Green, yellow, and red, for each device. If this is off, all icons are gray."
                            value={settings.withColors}
                        />
                        <Design.TableSwitchRow
                            label="Your own devices"
                            onValueChange={own => jsonStorage.set({ own })}
                            subLabel="Only you see this."
                            value={settings.own}
                        />
                    </Design.TableRowGroup>
                    <Design.TableRowGroup
                        description="Discord only tells where friends and the members on your screen are online. Offline and invisible users have no icon."
                        title="What the icons mean"
                    >
                        {Object.values(Platforms).map(({ name, icon }) => (
                            <Design.TableRow
                                icon={<TableRowAssetIcon name={icon} />}
                                key={name}
                                label={name}
                            />
                        ))}
                    </Design.TableRowGroup>
                </Design.Stack>
            </ScrollView>
        </Page>
    )
}
