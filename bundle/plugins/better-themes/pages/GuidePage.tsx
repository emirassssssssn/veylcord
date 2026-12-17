import { Design } from '@veylcord/discord/design'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import { Text, View } from 'react-native'
import { Guide } from '../guide'
import { toast } from './model'
import { Screen } from './navigation'
import type { Navigation } from './navigation'

/** How theme code works, with examples to copy. */
export default function GuidePage({ nav }: { nav: Navigation }) {
    return (
        <Screen nav={nav} title="How theme code works">
            {Guide.map(({ code, text, title }) => (
                <View key={title} style={{ gap: 8 }}>
                    <Design.Text color="text-strong" variant="heading-md/bold">
                        {title}
                    </Design.Text>
                    <Design.Text color="text-default" variant="text-md/medium">
                        {text}
                    </Design.Text>
                    {code && (
                        <>
                            <Design.Text
                                color="text-muted"
                                selectable
                                variant="text-sm/medium"
                            >
                                <Text style={{ fontFamily: 'monospace' }}>
                                    {code}
                                </Text>
                            </Design.Text>
                            <View style={{ alignSelf: 'flex-start' }}>
                                <Design.Button
                                    onPress={() => {
                                        Clipboard.setString(code)
                                        toast('Copied the example')
                                    }}
                                    size="sm"
                                    text="Copy"
                                    variant="secondary"
                                />
                            </View>
                        </>
                    )}
                </View>
            ))}
        </Screen>
    )
}
