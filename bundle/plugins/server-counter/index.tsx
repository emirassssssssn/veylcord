import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { insteadJSX } from '@veylcord/react/jsx-runtime'
import Counter from './Counter'
import Settings from './Settings'
import type { FC } from 'react'

export interface Storage {
    withWord: boolean
}

/** The line between private messages and servers. */
const LinePath = 'modules/guilds_bar/native/GuildsBarSeparator.tsx'

export default plugin<{ jsonStorage: Storage }>({
    jsonStorage: { load: true, default: { withWord: true } },
    start({ cleanup, jsonStorage, plugin }) {
        cleanup(
            getModuleWithImportedPath<{ default: FC }>(
                LinePath,
                ({ default: Line }) => {
                    cleanup(
                        insteadJSX(Line, ([type, props, key], jsx) =>
                            jsx(
                                Counter,
                                { line: jsx(type, props), jsonStorage },
                                key,
                            ),
                        ),
                    )
                },
            ),
        )

        // The list is already on the screen
        if (plugin.startedLate) plugin.requireReload()
    },
    stop({ plugin }) {
        plugin.requireReload()
    },
    SettingsComponent: Settings,
})
