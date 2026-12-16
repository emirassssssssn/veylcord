import { defineLazyProperty } from '@veylcord/utils/object'
import type { InitPluginApi } from '@veylcord/plugins/types'

export function init({
    decorate,
    unscoped: {
        discord: {
            common: {
                logger: { Logger },
            },
        },
    },
}: InitPluginApi) {
    decorate(plugin => {
        defineLazyProperty(
            plugin.api,
            'logger',
            () => new Logger(`Veylcord > Plugins (${plugin.manifest.id})`),
        )
    })
}
