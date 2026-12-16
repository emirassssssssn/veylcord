import {
    registerSettingsItems,
    registerSettingsSection,
} from '@veylcord/discord/modules/settings'
import { Platform } from 'react-native'
import { Setting } from './constants'
import HermesVersionSetting from './definitions/HermesVersionSetting'
import LoaderVersionSetting from './definitions/LoaderVersionSetting'
import ReactNativeVersionSetting from './definitions/ReactNativeVersionSetting'
import ReactVersionSetting from './definitions/ReactVersionSetting'
import ReloadSetting from './definitions/ReloadSetting'
import VeylcordDeveloperModeSetting from './definitions/VeylcordDeveloperModeSetting'
import VeylcordDiscordSetting from './definitions/VeylcordDiscordSetting'
import VeylcordLicenseSetting from './definitions/VeylcordLicenseSetting'
import VeylcordNetworkSetting from './definitions/VeylcordNetworkSetting'
import VeylcordSetting from './definitions/VeylcordSetting'
import VeylcordSourceRepositorySetting from './definitions/VeylcordSourceRepositorySetting'
import VeylcordVersionSetting from './definitions/VeylcordVersionSetting'

registerSettingsItems({
    [Setting.Veylcord]: VeylcordSetting,
    [Setting.VeylcordNetwork]: VeylcordNetworkSetting,
    [Setting.VeylcordSourceRepository]: VeylcordSourceRepositorySetting,
    [Setting.VeylcordLicense]: VeylcordLicenseSetting,
    [Setting.VeylcordDiscord]: VeylcordDiscordSetting,
    [Setting.Reload]: ReloadSetting,
    [Setting.VeylcordDeveloperMode]: VeylcordDeveloperModeSetting,
    [Setting.VeylcordVersion]: VeylcordVersionSetting,
    [Setting.ReactVersion]: ReactVersionSetting,
    [Setting.ReactNativeVersion]: ReactNativeVersionSetting,
    [Setting.HermesVersion]: HermesVersionSetting,
    [Setting.LoaderVersion]: LoaderVersionSetting,
})

registerSettingsSection('VEYLCORD', {
    label: 'Veylcord',
    // Only the Android loader has the network engine
    settings:
        Platform.OS === 'android'
            ? [Setting.Veylcord, Setting.VeylcordNetwork]
            : [Setting.Veylcord],
})
