import Page from '@veylcord/components/Page'
import { Design } from '@veylcord/discord/design'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from '.'
import type { CounterStyle } from './text'

export default function Settings({
    api: { jsonStorage },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const settings = jsonStorage.use()

    return (
        <Page>
            <Design.TableRadioGroup<CounterStyle>
                description="The counter is above the send button while you write. Near the limit, it changes its color."
                onChange={style => jsonStorage.set({ style })}
                title="What to show"
                value={settings?.style ?? 'limit'}
            >
                <Design.TableRadioRow
                    label="Characters and limit"
                    subLabel="Such as 120/2000"
                    value="limit"
                />
                <Design.TableRadioRow
                    label="Characters"
                    subLabel="Such as 120"
                    value="count"
                />
                <Design.TableRadioRow
                    label="Characters left"
                    subLabel="Such as 1880"
                    value="left"
                />
            </Design.TableRadioGroup>
        </Page>
    )
}
