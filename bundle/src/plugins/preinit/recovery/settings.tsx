import {
    onSettingsModulesLoaded,
    registerSettingsItem,
} from '@veylcord/discord/modules/settings'
import { Setting } from '~plugins/start/settings/constants'
import VeylcordEnterRecoveryModeSetting from './definitions/VeylcordEnterRecoveryModeSetting'

onSettingsModulesLoaded(() => {
    registerSettingsItem(
        Setting.VeylcordEnterRecoveryMode,
        VeylcordEnterRecoveryModeSetting,
    )
})
