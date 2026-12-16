import * as PluginsApiConstants from '@veylcord/plugins/constants'
import * as PluginsApiUtils from '@veylcord/plugins/utils'

export interface PluginApiPlugins {
    utils: typeof import('@veylcord/plugins/utils')
    constants: typeof import('@veylcord/plugins/constants')
}

export const plugins: PluginApiPlugins = {
    constants: PluginsApiConstants,
    utils: PluginsApiUtils,
}
