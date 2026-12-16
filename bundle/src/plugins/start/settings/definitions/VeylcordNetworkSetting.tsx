import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { RouteNames, Setting } from '../constants'
import defer * as VeylcordNetworkSettingScreen from '../screens/VeylcordNetworkSettingScreen'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordNetworkSetting: SettingsItem = {
    parent: null,
    type: 'route',
    IconComponent: () => <TableRowAssetIcon name="GlobeEarthIcon" />,
    useTitle: () => 'Network',
    screen: {
        route: RouteNames[Setting.VeylcordNetwork],
        getComponent: () => VeylcordNetworkSettingScreen.default,
    },
}

export default VeylcordNetworkSetting
