import { getAssetIdByName } from '@veylcord/assets'
import SearchInput from '@veylcord/components/SearchInput'
import { Design } from '@veylcord/discord/design'
import { useState } from 'react'
import { FlatList, Image, Pressable, View } from 'react-native'
import IconButton from './IconButton'
import { getLanguageName, Languages, PlainText } from './languages'
import { useStyles } from './styles'

interface Option {
    /** Nothing stands for the language that the plugin finds itself. */
    id?: string
    name: string
    /** Endings of files, to search for them. */
    types: string
}

/** Changes the colors of a file, like the button `<>` on computers. */
export default function LanguageList({
    choice,
    found,
    onChoose,
    onClose,
}: {
    /** What the user chose before. */
    choice?: string
    /** What the plugin found. */
    found: string
    onChoose(id?: string): void
    onClose(): void
}) {
    const styles = useStyles()
    const [query, setQuery] = useState('')

    const words = query.trim().toLowerCase()
    const options: Option[] = [
        { name: `Automatic (${getLanguageName(found)})`, types: '' },
        { id: PlainText, name: getLanguageName(PlainText), types: 'txt' },
        ...Languages.map(({ id, name, types }) => ({
            id,
            name,
            types: types.join(' '),
        })),
    ].filter(({ name, types }) =>
        `${name} ${types}`.toLowerCase().includes(words),
    )

    return (
        <View style={styles.page}>
            <View style={styles.topBar}>
                <View style={styles.grow}>
                    <SearchInput onChange={setQuery} value={query} />
                </View>
                <IconButton icon="XSmallIcon" label="Close" onPress={onClose} />
            </View>
            <FlatList
                data={options}
                keyExtractor={({ id = '' }) => id}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                    <Design.Text
                        color="text-muted"
                        style={[styles.centerText, { padding: 24 }]}
                        variant="text-md/medium"
                    >
                        No language has this name.
                    </Design.Text>
                }
                renderItem={({ item: { id, name } }) => (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: id === choice }}
                        onPress={() => onChoose(id)}
                        style={styles.languageRow}
                    >
                        <Design.Text
                            color="text-default"
                            style={styles.grow}
                            variant="text-md/medium"
                        >
                            {name}
                        </Design.Text>
                        {id === choice && (
                            <Image
                                source={getAssetIdByName(
                                    'CheckmarkSmallIcon',
                                    'png',
                                )}
                                style={styles.icon}
                            />
                        )}
                    </Pressable>
                )}
                style={{ flex: 1 }}
            />
        </View>
    )
}
