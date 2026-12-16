import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { reloadApp } from '@veylcord/modules/native/app'
import {
    isDefaultsOnlyBoot,
    requestNextBootDefaultsOnly,
} from '@veylcord/plugins/_'
import { Setting } from '~plugins/start/settings/constants'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordEnterRecoveryModeSetting: SettingsItem = {
    parent: Setting.Veylcord,
    type: 'pressable',
    useIsDisabled: () => isDefaultsOnlyBoot,
    useTitle: () => 'Enter Recovery Mode',
    useDescription: () =>
        isDefaultsOnlyBoot
            ? 'Currently in Recovery Mode. Reload to exit.'
            : 'Run Veylcord with default plugins only for one boot. Use if plugins are causing issues.',
    IconComponent: () => <TableRowAssetIcon name="ShieldIcon" />,
    onPress: () => {
        requestNextBootDefaultsOnly()
        reloadApp()
    },
}

export default VeylcordEnterRecoveryModeSetting
