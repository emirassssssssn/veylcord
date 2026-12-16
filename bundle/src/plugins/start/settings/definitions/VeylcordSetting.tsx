import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { FullVersion } from '~/constants'
import VeylcordIcon from '~assets/VeylcordIcon'
import { RouteNames, Setting } from '../constants'
import defer * as VeylcordSettingScreen from '../screens/VeylcordSettingScreen'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordSetting: SettingsItem = {
    parent: null,
    type: 'route',
    IconComponent: () => <TableRowAssetIcon id={VeylcordIcon} />,
    useTitle: () => 'Veylcord',
    useTrailing: () => FullVersion,
    screen: {
        route: RouteNames[Setting.Veylcord],
        getComponent: () => VeylcordSettingScreen.default,
    },
}

export default VeylcordSetting
