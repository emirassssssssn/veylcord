import { Design } from '@veylcord/discord/design'
import { RootNavigationRef } from '@veylcord/discord/modules/main_tabs_v2'
import { RouteNames } from '../constants'
import type { AnyPlugin } from '@veylcord/plugins/_'

const { AlertModal, AlertActionButton, Text } = Design

export default function PluginsFailedToStartAlert({
    plugins,
}: {
    plugins: AnyPlugin[]
}) {
    const navigation = RootNavigationRef.getRootNavigationRef()

    return (
        <AlertModal
            title="Plugins failed to start"
            content={
                <Text variant="text-md/medium" color="text-default">
                    The following plugins encountered errors while starting:
                    {'\n'}
                    {plugins.map((plugin, index) => (
                        <>
                            {index ? ', ' : null}
                            <Text
                                key={plugin.manifest.id}
                                variant="text-md/bold"
                                color="text-default"
                            >
                                {plugin.manifest.name}
                            </Text>
                        </>
                    ))}
                </Text>
            }
            actions={
                <>
                    <AlertActionButton
                        variant="primary"
                        text="View failed plugins"
                        onPress={() => {
                            /**
                             * Discord's navigator hierarchy:
                             *
                             * main (Stack)
                             * - tabs (BottomTab)
                             *   - guilds
                             *   - notifications
                             *   - you
                             * - settings (Stack)
                             *   - ...
                             *   - (our screens)
                             */

                            const params = {
                                filter: ['Has Errors'],
                            }

                            if (
                                navigation.getCurrentRoute()?.name ===
                                RouteNames.VeylcordPlugins
                            )
                                navigation.setParams(params)
                            // React Navigation will bubble our requests to the main navigator if we're already in settings
                            else
                                navigation.navigate('settings', {
                                    screen: RouteNames.VeylcordPlugins,
                                    params,
                                })
                        }}
                    />
                    <AlertActionButton variant="secondary" text="Got it" />
                </>
            }
        />
    )
}
