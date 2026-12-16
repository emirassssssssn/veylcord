import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { ToastActionCreators } from '@veylcord/discord/actions'
import {
    disablePluginInActiveSlot,
    enablePluginInActiveSlot,
    isDefaultsOnlyBoot,
    pList,
    runPluginLate,
} from '@veylcord/plugins/_'
import { usePluginEnabledById } from '@veylcord/plugins/_/react'
import pluginHiddenApi from '~plugins/preinit/api.hidden'
import { Setting } from '../constants'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordDeveloperModeSetting: SettingsItem = {
    parent: Setting.Veylcord,
    type: 'toggle',
    IconComponent: () => <TableRowAssetIcon name="WrenchIcon" />,
    useTitle: () => 'Developer Mode',
    useDescription: () =>
        isDefaultsOnlyBoot
            ? 'Unavailable in Recovery Mode. Reload to exit.'
            : 'Exposes internal Veylcord APIs for development purposes. Makes client mod detection easier. Use with caution.',
    useIsDisabled: () => isDefaultsOnlyBoot,
    useValue: () => usePluginEnabledById(pluginHiddenApi),
    onValueChange: enabled => {
        const plugin = pList.get(pluginHiddenApi)
        if (!plugin) return

        if (enabled)
            enablePluginInActiveSlot(plugin, true)
                .then(() => runPluginLate(plugin))
                .catch(showFailureToast)
        else disablePluginInActiveSlot(plugin).catch(showFailureToast)
    },
}

function showFailureToast(e: unknown) {
    ToastActionCreators.open('VEYLCORD_DEVELOPER_MODE_FAILED', {
        text: `Failed to toggle Developer Mode: ${e instanceof Error ? e.message : String(e)}`,
        variant: 'critical',
    })
}

export default VeylcordDeveloperModeSetting
