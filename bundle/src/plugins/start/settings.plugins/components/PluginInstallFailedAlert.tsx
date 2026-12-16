import { Design } from '@veylcord/discord/design'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import { formatPluginSystemErrorPayload } from '@veylcord/plugins/_'
import type { PluginSystemErrorPayload } from '@veylcord/plugins/_'

const { AlertModal, AlertActionButton, Text } = Design

export default function PluginInstallFailedAlert({
    error,
}: {
    error: PluginSystemErrorPayload
}) {
    return (
        <AlertModal
            title="Plugin install failed"
            content={
                <Text variant="text-md/medium" color="text-feedback-critical">
                    {error.message}
                </Text>
            }
            actions={
                <>
                    <AlertActionButton text="Got it" />
                    <AlertActionButton
                        text="Copy details"
                        variant="secondary"
                        onPress={() => {
                            Clipboard.setString(
                                formatPluginSystemErrorPayload(error),
                            )
                        }}
                    />
                </>
            }
        />
    )
}
