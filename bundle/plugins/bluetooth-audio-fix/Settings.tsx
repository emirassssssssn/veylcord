import Page from '@veylcord/components/Page'
import { Design } from '@veylcord/discord/design'
import { useSyncExternalStore } from 'react'
import { ScrollView } from 'react-native'
import { running } from './fix'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from '.'
import type { FixState } from './fix'

const subscribe = (listener: () => void) =>
    running.fix?.subscribe(listener) ?? (() => {})

const getState = () => running.fix?.getState()

function describe(state?: FixState) {
    if (!state)
        return 'It is off, or it does not know the sound of this Discord version.'
    if (state.isOn)
        return 'On. Your headphones sound clear, and your phone listens to you.'
    if (!state.isInCall) return 'Ready. It starts with your next call.'
    if (state.isOtherChosen)
        return 'Off, as you chose another output. Choose your headphones in the call to turn it on.'
    return 'Off, as there are no Bluetooth headphones that need it.'
}

export default function Settings({
    api: { jsonStorage },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const { isAlways = false, showMessage = true } = jsonStorage.use() ?? {}
    const state = useSyncExternalStore(subscribe, getState)

    return (
        <Page spacing={0}>
            <ScrollView style={{ flex: 1 }}>
                <Design.Stack spacing={24} style={{ paddingBottom: 32 }}>
                    <Design.TableRowGroup
                        description="Bluetooth can't send clear sound and the voice of its microphone at the same time. Discord chooses the microphone, so everything sounds like a phone call. With the fix, calls play like music, and the microphone of your phone is used. Keep your phone near you."
                        title="Right now"
                    >
                        <Design.TableRow
                            label="Fix"
                            subLabel={describe(state)}
                        />
                        <Design.TableRow
                            label="Headphones"
                            subLabel={state?.headphones ?? 'None found'}
                        />
                    </Design.TableRowGroup>
                    <Design.TableRadioGroup<string>
                        onChange={value =>
                            jsonStorage.set({ isAlways: value === 'always' })
                        }
                        title="Use the fix"
                        value={isAlways ? 'always' : 'bluetooth'}
                    >
                        <Design.TableRadioRow
                            label="With Bluetooth headphones"
                            subLabel="Calls without them stay as they are."
                            value="bluetooth"
                        />
                        <Design.TableRadioRow
                            label="In every call"
                            subLabel="Only if your headphones are connected, but not found above."
                            value="always"
                        />
                    </Design.TableRadioGroup>
                    <Design.TableRowGroup>
                        <Design.TableSwitchRow
                            label="Show a message"
                            onValueChange={showMessage =>
                                jsonStorage.set({ showMessage })
                            }
                            subLabel="Tells you in a call when the fix turns on."
                            value={showMessage}
                        />
                    </Design.TableRowGroup>
                </Design.Stack>
            </ScrollView>
        </Page>
    )
}
