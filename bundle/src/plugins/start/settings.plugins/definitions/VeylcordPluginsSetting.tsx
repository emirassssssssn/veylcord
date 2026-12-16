import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { isDefaultsOnlyBoot } from '@veylcord/plugins/_'
import { useEnabledPluginCountInActiveSlot } from '@veylcord/plugins/_/react'
import { RouteNames, Setting } from '../constants'
import defer * as VeylcordPluginsSettingScreen from '../screens/VeylcordPluginsSettingScreen'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordPluginsSetting: SettingsItem = {
    parent: null,
    type: 'route',
    IconComponent: () => <TableRowAssetIcon name="PuzzlePieceIcon" />,
    useTitle: () => 'Plugins',
    useTrailing: () =>
        `${useEnabledPluginCountInActiveSlot()} enabled` +
        (isDefaultsOnlyBoot ? ' (recovery)' : ''),
    screen: {
        route: RouteNames[Setting.VeylcordPlugins],
        getComponent: () => VeylcordPluginsSettingScreen.default,
    },
}

export default VeylcordPluginsSetting
