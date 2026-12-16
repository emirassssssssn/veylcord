import { getAssetIdByName } from '@veylcord/assets'
import { styles } from '@veylcord/components/_'
import { Design } from '@veylcord/discord/design'
import { SettingListRenderer } from '@veylcord/discord/modules/settings/renderer'
import { Image, Linking, ScrollView, StyleSheet, View } from 'react-native'
import VeylcordLogo from '~assets/VeylcordLogo'
import { Setting } from '../constants'

const { Button, Card, Stack, Text } = Design

export default function VeylcordSettingScreen() {
    return (
        <ScrollView style={{ flex: 1 }}>
            <Stack spacing={0}>
                <View style={{ padding: 16, paddingBottom: 0 }}>
                    <VeylcordCard />
                </View>
                <View>
                    <SettingListRenderer.SettingsList
                        node={{
                            type: 'list',
                            sections: [
                                {
                                    label: 'Veylcord',
                                    settings: [
                                        Setting.VeylcordVersion,
                                        Setting.LoaderVersion,
                                        Setting.VeylcordDiscord,
                                        Setting.VeylcordSourceRepository,
                                        Setting.VeylcordLicense,
                                    ],
                                },
                                {
                                    label: 'Versions',
                                    settings: [
                                        Setting.ReactVersion,
                                        Setting.ReactNativeVersion,
                                        Setting.HermesVersion,
                                    ],
                                },
                                {
                                    label: 'Actions',
                                    settings: [
                                        Setting.Reload,
                                        Setting.VeylcordEnterRecoveryMode,
                                    ],
                                },
                                {
                                    label: 'Developer',
                                    settings: [Setting.VeylcordDeveloperMode],
                                },
                            ],
                        }}
                    />
                </View>
            </Stack>
        </ScrollView>
    )
}

const cardStyles = StyleSheet.create({
    background: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
    },
    illustration: {
        width: 96,
        height: 96,
    },
})

function VeylcordCard() {
    return (
        <Card
            style={{
                position: 'relative',
                padding: 0,
                overflow: 'hidden',
            }}
        >
            <View
                style={[
                    cardStyles.background,
                    {
                        opacity: 0.5,
                        experimental_backgroundImage:
                            'linear-gradient(166deg, rgba(255, 136, 96, 0.33), rgba(255, 136, 96, 0)), ' +
                            'linear-gradient(45deg, rgba(255, 90, 54, 0), rgba(255, 90, 54, 0.5))',
                    },
                ]}
            />
            <View style={{ padding: 16 }}>
                <Stack style={styles.grow} direction="horizontal" spacing={16}>
                    <Stack spacing={16} style={styles.flex}>
                        <Stack spacing={6} style={styles.flex}>
                            <Text
                                variant="heading-lg/semibold"
                                color="text-strong"
                            >
                                Veylcord
                            </Text>
                            <Text variant="text-md/medium">
                                Plugins and more for Discord on your phone. Made
                                by emirassn.
                            </Text>
                        </Stack>
                        <Stack spacing={12} direction="horizontal">
                            <Button
                                size="sm"
                                icon={getAssetIdByName('Discord')}
                                text="Discord Server"
                                variant="primary-overlay"
                                onPress={() => {
                                    Linking.openURL(
                                        __BUILD_DISCORD_SERVER_URL__,
                                    )
                                }}
                            />
                        </Stack>
                    </Stack>
                    <Image
                        source={VeylcordLogo}
                        style={cardStyles.illustration}
                    />
                </Stack>
            </View>
        </Card>
    )
}
