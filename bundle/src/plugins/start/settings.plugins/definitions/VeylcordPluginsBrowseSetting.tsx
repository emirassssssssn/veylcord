import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { RouteNames, Setting } from '../constants'
import defer * as VeylcordPluginsBrowseSettingScreen from '../screens/VeylcordPluginsBrowseSettingScreen'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordPluginsBrowseSetting: SettingsItem = {
    parent: null,
    type: 'route',
    IconComponent: () => <TableRowAssetIcon name="PlusLargeIcon" />,
    useTitle: () => 'Browse Plugins',
    screen: {
        route: RouteNames[Setting.VeylcordPluginsBrowse],
        getComponent: () => VeylcordPluginsBrowseSettingScreen.default,
    },
}

export default VeylcordPluginsBrowseSetting
