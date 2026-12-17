import { Design } from '@veylcord/discord/design'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import { reloadApp } from '@veylcord/modules/native/app'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { Examples, StartCode } from '../examples'
import {
    downloadTheme,
    ImportError,
    importTheme,
    toDownloadUrl,
} from '../importers'
import { quote, setValue } from '../language/edit'
import { PaletteColors } from '../language/palette'
import { addTheme, chooseTheme, updateLibrary } from '../library'
import {
    getColorTables,
    getMark,
    isRuntimeConnected,
    setMark,
} from '../runtime'
import GuidePage from './GuidePage'
import {
    getColor,
    getName,
    save,
    toast,
    useCompiled,
    useLatest,
    useLibrary,
    useLookChanges,
} from './model'
import { Screen } from './navigation'
import { Row } from './rows'
import ThemePage, { createName } from './ThemePage'
import { confirm, Hint, Notice, RowStyle, Swatch } from './ui'
import type { CompiledTheme } from '../language/theme'
import type { Navigation } from './navigation'

/** All themes of the user. */
export default function HomePage({ nav }: { nav: Navigation }) {
    const { active, blocked, themes } = useLibrary()
    const [isImporting, setImporting] = useState(false)
    useLookChanges()

    const openTheme = (id: string) =>
        nav.open(nav => <ThemePage id={id} nav={nav} />)

    const add = (code: string) =>
        addTheme(code).then(openTheme, () =>
            toast("The theme couldn't be added"),
        )

    async function importFromClipboard() {
        if (isImporting) return
        setImporting(true)
        try {
            const text = await Clipboard.getString()
            const url = toDownloadUrl(text)
            const { code, notes } = importTheme(
                url ? await downloadTheme(url) : text,
                getColorTables(),
            )
            await add(code)
            if (notes.length) tellNotes(notes)
        } catch (e) {
            confirm({
                title: 'No theme added',
                content:
                    e instanceof ImportError
                        ? `${e.message} Copy the code of a theme, or a link to it, and try again.`
                        : "Something didn't work. Try again.",
                action: 'OK',
                onConfirm() {},
            })
        } finally {
            setImporting(false)
        }
    }

    const compiled = useCompiled(themes)
    const blockedTheme = compiled[themes.findIndex(({ id }) => id === blocked)]
    const mark = getMark()

    return (
        <Screen>
            {!isRuntimeConnected() && (
                <Notice
                    actions={[{ text: 'Restart Discord', onPress: reloadApp }]}
                    text="Themes have to be there before the first page of Discord. You can already make one now."
                    title="Discord has to restart once"
                />
            )}
            {blocked && blockedTheme && (
                <Notice
                    actions={[
                        {
                            text: 'Turn it on again',
                            onPress: () => save(chooseTheme(blocked)),
                        },
                        {
                            text: 'Leave it off',
                            onPress: () =>
                                save(updateLibrary({ blocked: undefined })),
                        },
                    ]}
                    text="Discord didn't get ready three times in a row while it was on. The theme may not be the reason."
                    title={`${getName(blockedTheme)} was turned off`}
                />
            )}
            {mark && (
                <Notice
                    actions={[
                        { text: 'Remove the mark', onPress: () => setMark(null) },
                    ]}
                    text={`${mark.key} in ${mark.path} is pink now.`}
                    title="A part is marked"
                />
            )}

            {themes.length > 0 && (
                <View style={{ gap: 12 }}>
                    {themes.map(({ id }, i) => (
                        <ThemeCard
                            isActive={id === active}
                            key={id}
                            onEdit={() => openTheme(id)}
                            onToggle={() =>
                                save(chooseTheme(id === active ? null : id))
                            }
                            theme={compiled[i]}
                        />
                    ))}
                </View>
            )}

            <Design.TableRowGroup
                description="Also reads themes of Veylcord, Vendetta, Revenge, and Bunny. A theme can only change how Discord looks, so it can't run code or read anything."
                hasIcons
                title={themes.length ? 'Add a theme' : 'Your first theme'}
            >
                <Row
                    about="Starts with two colors"
                    icon="PlusLargeIcon"
                    label="Make a new one"
                    onPress={() =>
                        void add(
                            setValue(
                                StartCode,
                                [['@theme']],
                                'name',
                                quote(createName('My theme')),
                            ),
                        )
                    }
                />
                <Row
                    about={
                        isImporting
                            ? 'One moment…'
                            : 'The code of a theme, or a link to it'
                    }
                    icon="ClipboardListIcon"
                    label="Add one that you copied"
                    onPress={() => void importFromClipboard()}
                />
                <Row
                    about="Ready to use, and to learn from"
                    icon="MagicWandIcon"
                    label="Examples"
                    onPress={() =>
                        nav.open(nav => (
                            <ExamplesPage
                                nav={nav}
                                onChoose={code => void add(code)}
                            />
                        ))
                    }
                />
                <Row
                    about="Everything that the code can do"
                    icon="CircleQuestionIcon"
                    label="How theme code works"
                    onPress={() => nav.open(nav => <GuidePage nav={nav} />)}
                />
            </Design.TableRowGroup>
        </Screen>
    )
}

const tellNotes = (notes: string[]) =>
    confirm({
        title: 'Added the theme',
        content: notes.join(' '),
        action: 'OK',
        onConfirm() {},
    })

/** The parts of a theme that its card shows. */
function readCard(theme: CompiledTheme) {
    const { author, description } = theme.info
    return {
        name: getName(theme),
        about:
            [author && `By ${author}`, description]
                .filter(Boolean)
                .join('. ') || 'No description',
        background: getColor(theme, PaletteColors.background),
        text: getColor(theme, PaletteColors.text),
        accent: getColor(theme, PaletteColors.accent),
        others: [
            getColor(theme, 'BACKGROUND_SURFACE_HIGH'),
            getColor(theme, PaletteColors.accent),
            getColor(theme, 'TEXT_LINK'),
        ],
    }
}

/** Shows a theme in its own colors. */
function ThemeCard({
    isActive,
    onEdit,
    onToggle,
    theme,
}: {
    isActive: boolean
    onEdit(): void
    onToggle(): void
    /** Nothing while it isn't ready yet. */
    theme: CompiledTheme | undefined
}) {
    const edit = useLatest(onEdit)
    const toggle = useLatest(onToggle)

    return useMemo(() => {
        const card = theme && readCard(theme)
        return (
            <View
                style={{
                    gap: 12,
                    padding: 16,
                    borderRadius: 16,
                    borderWidth: 2,
                    borderColor: (isActive && card?.accent) || '#80848e40',
                    backgroundColor: card?.background,
                }}
            >
                <View style={RowStyle}>
                    <View style={{ flex: 1 }}>
                        <Design.Text
                            lineClamp={1}
                            style={card && { color: card.text }}
                            variant="text-lg/bold"
                        >
                            {card?.name ?? 'One moment…'}
                        </Design.Text>
                        <Design.Text
                            lineClamp={2}
                            style={card && { color: card.text, opacity: 0.75 }}
                            variant="text-sm/medium"
                        >
                            {card?.about ?? ' '}
                        </Design.Text>
                    </View>
                    {card?.others.map((color, i) => (
                        <Swatch color={color} key={i} />
                    ))}
                </View>
                <View style={RowStyle}>
                    <View style={{ flex: 1 }}>
                        <Design.Button
                            onPress={toggle}
                            size="sm"
                            text={isActive ? 'Turn off' : 'Use'}
                            variant={isActive ? 'secondary' : 'primary'}
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Design.Button
                            onPress={edit}
                            size="sm"
                            text="Change"
                            variant="secondary"
                        />
                    </View>
                </View>
            </View>
        )
    }, [edit, isActive, theme, toggle])
}

function ExamplesPage({
    nav,
    onChoose,
}: {
    nav: Navigation
    onChoose(code: string): void
}) {
    return (
        <Screen nav={nav} title="Examples">
            <Hint>
                These become themes of your own, so you can change everything in
                them. Their code has notes about how they work.
            </Hint>
            <Design.TableRowGroup>
                {Examples.map(({ about, code, name }) => (
                    <Row
                        about={about}
                        key={name}
                        label={name}
                        onPress={() => {
                            nav.back()
                            onChoose(
                                setValue(
                                    code,
                                    [['@theme']],
                                    'name',
                                    quote(createName(name)),
                                ),
                            )
                        }}
                    />
                ))}
            </Design.TableRowGroup>
        </Screen>
    )
}
