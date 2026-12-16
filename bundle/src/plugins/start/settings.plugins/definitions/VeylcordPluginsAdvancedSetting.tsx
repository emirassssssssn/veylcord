import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { RouteNames, Setting } from '../constants'
import defer * as VeylcordPluginsAdvancedSettingScreen from '../screens/VeylcordPluginsAdvancedSettingScreen'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordPluginsAdvancedSetting: SettingsItem = {
    parent: null,
    type: 'route',
    IconComponent: () => <TableRowAssetIcon name="SettingsIcon" />,
    useTitle: () => 'Advanced',
    screen: {
        route: RouteNames[Setting.VeylcordPluginsAdvanced],
        getComponent: () => VeylcordPluginsAdvancedSettingScreen.default,
    },
}

export default VeylcordPluginsAdvancedSetting
