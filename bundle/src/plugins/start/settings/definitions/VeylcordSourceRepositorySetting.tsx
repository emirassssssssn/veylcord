import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { Linking } from 'react-native'
import { Setting } from '../constants'
import type { SettingsItem } from '@veylcord/discord/modules/settings'

const VeylcordSourceRepositorySetting: SettingsItem = {
    parent: Setting.Veylcord,
    IconComponent: () => <TableRowAssetIcon name="PaperIcon" />,
    useTitle: () => 'Source Code',
    useDescription: () => __BUILD_SOURCE_REPOSITORY_URL__!,
    usePredicate: () => Boolean(__BUILD_SOURCE_REPOSITORY_URL__),
    onPress: () => {
        Linking.openURL(__BUILD_SOURCE_REPOSITORY_URL__!)
    },
    type: 'pressable',
}

export default VeylcordSourceRepositorySetting
