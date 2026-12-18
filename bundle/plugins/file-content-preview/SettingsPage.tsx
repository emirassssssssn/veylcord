import Page from '@veylcord/components/Page'
import { Design } from '@veylcord/discord/design'
import { ScrollView } from 'react-native'
import { report } from './report'
import { TextSizes, useSettings } from './settings'
import { useValue } from './value'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from './settings'

export default function SettingsPage({
    api: { jsonStorage, plugin },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const settings = useSettings(jsonStorage)
    const { parts, last } = useValue(report)

    return (
        <Page spacing={0}>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
                <Design.Stack spacing={24} style={{ paddingBottom: 32 }}>
                    <Design.TableRowGroup title="Chats">
                        <Design.TableSwitchRow
                            label="Files with their text"
                            onValueChange={isInChat =>
                                jsonStorage.set({ isInChat })
                            }
                            subLabel="Shows the start of text files in chats, like Discord on computers. Downloads up to 16 KB of each one. Open the chat again to see the change."
                            value={settings.isInChat}
                        />
                        <Design.TableRow
                            label={`Version ${plugin.manifest.version}`}
                            subLabel={`Connected to ${parts} of 4 parts of the chat. ${last ?? 'No text file in a chat yet.'}`}
                            subLabelLineClamp={6}
                        />
                    </Design.TableRowGroup>
                    <Design.TableRowGroup title="Open files">
                        <Design.TableSwitchRow
                            label="Tap on a text file"
                            onValueChange={opensOnTap =>
                                jsonStorage.set({ opensOnTap })
                            }
                            subLabel="Opens the preview, and not the browser. The preview has a button for the browser."
                            value={settings.opensOnTap}
                        />
                        <Design.TableSwitchRow
                            label="Menu of messages"
                            onValueChange={isInMenu =>
                                jsonStorage.set({ isInMenu })
                            }
                            subLabel="Hold a message with a file to find its preview. This also works for files of an unknown type."
                            value={settings.isInMenu}
                        />
                    </Design.TableRowGroup>
                    <Design.TableRowGroup title="Text">
                        <Design.TableSwitchRow
                            label="Wrap long lines"
                            onValueChange={wraps => jsonStorage.set({ wraps })}
                            subLabel="If this is off, you can move the text to the side."
                            value={settings.wraps}
                        />
                        <Design.TableSwitchRow
                            label="Line numbers"
                            onValueChange={hasNumbers =>
                                jsonStorage.set({ hasNumbers })
                            }
                            value={settings.hasNumbers}
                        />
                    </Design.TableRowGroup>
                    <Design.TableRadioGroup
                        defaultValue={String(settings.textSize)}
                        onChange={size =>
                            jsonStorage.set({ textSize: Number(size) })
                        }
                        title="Text size"
                    >
                        {TextSizes.map(({ label, size }) => (
                            <Design.TableRadioRow
                                key={size}
                                label={label}
                                value={String(size)}
                            />
                        ))}
                    </Design.TableRadioGroup>
                    <Design.TextInput
                        defaultValue={settings.moreTypes}
                        description="The plugin knows hundreds of types. If yours is missing, write its ending here. Open the chat again to see the change."
                        label="More types of text files"
                        onChange={moreTypes => jsonStorage.set({ moreTypes })}
                        placeholder="abc, xyz"
                    />
                </Design.Stack>
            </ScrollView>
        </Page>
    )
}
