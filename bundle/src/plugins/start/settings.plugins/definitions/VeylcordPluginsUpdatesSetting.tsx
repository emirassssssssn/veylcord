import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { RouteNames, Setting } from '../constants'
import defer * as VeylcordPluginsUpdatesSettingScreen from '../screens/VeylcordPluginsUpdatesSettingScreen'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordPluginsUpdatesSetting: SettingsItem = {
    parent: null,
    type: 'route',
    IconComponent: () => <TableRowAssetIcon name="DownloadIcon" />,
    useTitle: () => 'Plugin Updates',
    screen: {
        route: RouteNames[Setting.VeylcordPluginsUpdates],
        getComponent: () => VeylcordPluginsUpdatesSettingScreen.default,
    },
}

export default VeylcordPluginsUpdatesSetting
