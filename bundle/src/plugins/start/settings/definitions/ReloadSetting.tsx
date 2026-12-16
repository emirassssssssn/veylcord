import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { reloadApp } from '@veylcord/modules/native/app'
import { Setting } from '../constants'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const ReloadSetting: SettingsItem = {
    parent: Setting.Veylcord,
    IconComponent: () => <TableRowAssetIcon name="RetryIcon" />,
    useTitle: () => 'Reload App',
    onPress: () => {
        reloadApp()
    },
    type: 'pressable',
}

export default ReloadSetting
