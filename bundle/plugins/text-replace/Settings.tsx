import Page from '@veylcord/components/Page'
import { Design } from '@veylcord/discord/design'
import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'
import type { PluginApi } from '@veylcord/plugins/types'
import type { Storage } from '.'
import type { Rule } from './replace'

export default function Settings({
    api: { jsonStorage },
}: {
    api: PluginApi<{ jsonStorage: Storage }>
}) {
    const [rules, setRules] = useState<Rule[]>([])

    useEffect(() => {
        jsonStorage.get().then(storage => setRules(storage.rules))
    }, [jsonStorage])

    function save(changed: Rule[]) {
        setRules(changed)
        jsonStorage.set({ rules: changed })
    }

    const change = (index: number, part: Partial<Rule>) =>
        save(
            rules.map((rule, i) => (i === index ? { ...rule, ...part } : rule)),
        )

    return (
        <Page spacing={0}>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
                <Design.Stack spacing={24} style={{ paddingBottom: 32 }}>
                    {rules.map((rule, index) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: rules have no identity
                        <Design.Stack key={index} spacing={8}>
                            <Design.TextInput
                                label="Word"
                                onChange={from => change(index, { from })}
                                placeholder="brb"
                                size="md"
                                value={rule.from}
                            />
                            <Design.TextInput
                                label="Replace with"
                                onChange={to => change(index, { to })}
                                placeholder="be right back"
                                size="md"
                                value={rule.to}
                            />
                            <View style={{ alignSelf: 'flex-start' }}>
                                <Design.Button
                                    onPress={() =>
                                        save(
                                            rules.filter((_, i) => i !== index),
                                        )
                                    }
                                    size="sm"
                                    text="Remove"
                                    variant="destructive"
                                />
                            </View>
                        </Design.Stack>
                    ))}
                    <Design.Button
                        onPress={() => save([...rules, { from: '', to: '' }])}
                        text="Add word"
                        variant="primary"
                    />
                </Design.Stack>
            </ScrollView>
        </Page>
    )
}
