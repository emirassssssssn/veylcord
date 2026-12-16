export const Setting = {
    VeylcordPlugins: 'VeylcordPlugins',
    VeylcordPluginsAdvanced: 'VeylcordPluginsAdvanced',
    VeylcordPluginsBrowse: 'VeylcordPluginsBrowse',
    VeylcordPluginsUpdates: 'VeylcordPluginsUpdates',
} as const

export const RouteNames = {
    [Setting.VeylcordPlugins]: 'Veylcord Plugins',
    [Setting.VeylcordPluginsAdvanced]: 'Veylcord Plugins Advanced',
    [Setting.VeylcordPluginsBrowse]: 'Browse Plugins',
    [Setting.VeylcordPluginsUpdates]: 'Plugin Updates',
} as const
