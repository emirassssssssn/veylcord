import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { BuildEnvironment, FullVersion } from '~/constants'
import VeylcordIcon from '~assets/VeylcordIcon'
import { Setting } from '../constants'
import { CopyableSetting } from './shared'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordVersionSetting: SettingsItem = CopyableSetting(
    {
        parent: Setting.Veylcord,
        IconComponent: () => <TableRowAssetIcon id={VeylcordIcon} />,
        useTitle: () => 'Veylcord',
    },
    () => `${FullVersion} (${BuildEnvironment})`,
)

export default VeylcordVersionSetting
