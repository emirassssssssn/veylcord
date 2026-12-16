export const Setting = {
    // MAIN SETTINGS

    Veylcord: 'Veylcord',
    VeylcordNetwork: 'VeylcordNetwork',

    // SUBSETTINGS

    VeylcordDiscord: 'VeylcordDiscord',
    VeylcordSourceRepository: 'VeylcordSourceRepository',
    VeylcordLicense: 'VeylcordLicense',
    Reload: 'Reload',
    VeylcordDeveloperMode: 'VeylcordDeveloperMode',
    VeylcordEnterRecoveryMode: 'VeylcordEnterRecoveryMode',

    VeylcordVersion: 'VeylcordVersion',
    ReactVersion: 'ReactVersion',
    ReactNativeVersion: 'ReactNativeVersion',
    HermesVersion: 'HermesVersion',
    LoaderVersion: 'LoaderVersion',
} as const

export const RouteNames = {
    [Setting.Veylcord]: 'Veylcord',
    [Setting.VeylcordNetwork]: 'Network',
} as const
