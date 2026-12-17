import { Design } from '@veylcord/discord/design'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import { getBlockNames, getValues, quote, setValue } from '../language/edit'
import { PaletteColors } from '../language/palette'
import { addTheme, chooseTheme, deleteTheme, getLibrary } from '../library'
import { isRuntimeConnected } from '../runtime'
import ChatPage from './ChatPage'
import CodePage from './CodePage'
import ColorsPage from './ColorsPage'
import { getIconsOf } from './icon-edits'
import IconsPage from './IconsPage'
import {
    compileSaved,
    getColor,
    getName,
    save,
    toast,
    useEditor,
} from './model'
import { Screen } from './navigation'
import PartsPage from './PartsPage'
import { Row, ValueRow } from './rows'
import { SitesGroup } from './sites'
import SizesPage, { ShapePage } from './SizesPage'
import TextPage from './TextPage'
import { confirm } from './ui'
import { openText } from './ValueSheet'
import type { Base } from '../language/palette'
import type { Navigation } from './navigation'

const InfoPath = [['@theme']]
const FollowDiscord = 'discord'

const BaseLabels: Record<Base, string> = {
    dark: 'Dark',
    ash: 'Ash',
    onyx: 'Onyx',
    light: 'Light',
}

const PaletteLabels: Record<keyof typeof PaletteColors, [string, string]> = {
    background: ['Background', 'All grays of Discord follow it'],
    text: ['Text', 'Follows the background if you leave it out'],
    accent: ['Accent', "Replaces Discord's blurple"],
}

const count = (number: number) => (number ? `${number} changed` : undefined)

/** Everything that a theme can change. */
export default function ThemePage({ id, nav }: { id: string; nav: Navigation }) {
    const editor = useEditor(id)
    if (!editor) return null

    const { code, isActive, theme } = editor
    const { info, problems } = theme
    const mistakes = problems.filter(({ isWarning }) => !isWarning).length

    const countValues = (section: string) =>
        Object.keys(getValues(code, [[section]])).length
    const parts = getBlockNames(code, []).filter(
        ([section]) => section === 'style',
    ).length

    const infoRow = (name: 'name' | 'author', label: string) => (
        <Row
            label={label}
            onPress={() =>
                openText({
                    title: label,
                    text: info[name] ?? '',
                    placeholder: label,
                    check: text =>
                        text.length > 40
                            ? 'This can have up to 40 letters'
                            : text || name === 'author'
                              ? undefined
                              : 'A theme needs a name',
                    onSave: text =>
                        editor.set(
                            InfoPath,
                            name,
                            text ? quote(text) : undefined,
                        ),
                })
            }
            trailing={info[name] ?? 'Not set'}
        />
    )

    return (
        <Screen nav={nav} title={getName(theme)}>
            <Design.TableRowGroup>
                <Design.TableSwitchRow
                    label="Use this theme"
                    onValueChange={isOn => save(chooseTheme(isOn ? id : null))}
                    subLabel={
                        isRuntimeConnected()
                            ? 'Changes show up right away while it is on'
                            : 'Shows up after Discord restarts'
                    }
                    value={isActive}
                />
                <Row
                    about={
                        mistakes
                            ? `${mistakes === 1 ? '1 mistake' : `${mistakes} mistakes`} to look at`
                            : 'Write the theme yourself'
                    }
                    icon="TextIcon"
                    label="Code"
                    onPress={() => nav.open(nav => <CodePage id={id} nav={nav} />)}
                />
            </Design.TableRowGroup>

            <SitesGroup editor={editor} />

            <Design.TableRowGroup
                description="Three colors are enough for a whole theme, and everything below can still be changed on its own."
                title="Main colors"
            >
                {(
                    Object.keys(PaletteLabels) as (keyof typeof PaletteLabels)[]
                ).map(name => (
                    <ValueRow
                        about={PaletteLabels[name][1]}
                        editor={editor}
                        key={name}
                        kind={{ type: 'color' }}
                        label={PaletteLabels[name][0]}
                        name={name}
                        own={getColor(theme, PaletteColors[name])}
                        path={[['palette']]}
                    />
                ))}
            </Design.TableRowGroup>

            <Design.TableRowGroup hasIcons title="Everything">
                <Row
                    about="Each color by what it is for"
                    icon="PaintPaletteIcon"
                    label="Colors"
                    onPress={() =>
                        nav.open(nav => (
                            <ColorsPage id={id} nav={nav} section="colors" />
                        ))
                    }
                    trailing={count(countValues('colors'))}
                />
                <Row
                    about="The scales that all colors come from"
                    icon="EyeDropperIcon"
                    label="Raw colors"
                    onPress={() =>
                        nav.open(nav => <ColorsPage id={id} nav={nav} section="raw" />)
                    }
                    trailing={count(countValues('raw'))}
                />
                <Row
                    about="All at once, or each kind of text"
                    icon="LettersIcon"
                    label="Fonts and texts"
                    onPress={() => nav.open(nav => <TextPage id={id} nav={nav} />)}
                    trailing={count(
                        countValues('text') +
                            getBlockNames(code, [['text']]).length,
                    )}
                />
                <Row
                    about="Colors and pictures of all icons"
                    icon="StarIcon"
                    label="Icons"
                    onPress={() => nav.open(nav => <IconsPage id={id} nav={nav} />)}
                    trailing={count(getIconsOf(code).size)}
                />
                <Row
                    about="Round or sharp, wide or narrow, shadows"
                    icon="GridSquareIcon"
                    label="Corners and spaces"
                    onPress={() => nav.open(nav => <ShapePage id={id} nav={nav} />)}
                    trailing={count(
                        countValues('corners') + countValues('layout'),
                    )}
                />
                <Row
                    about="Heights, widths, and gaps with a name"
                    icon="ArrowLargeUpIcon"
                    label="Sizes"
                    onPress={() => nav.open(nav => <SizesPage id={id} nav={nav} />)}
                    trailing={count(countValues('sizes'))}
                />
                <Row
                    about="Single pieces of Discord, down to each style"
                    icon="PuzzlePieceIcon"
                    label="Parts"
                    onPress={() => nav.open(nav => <PartsPage id={id} nav={nav} />)}
                    trailing={count(parts)}
                />
                <Row
                    about="A picture behind the messages"
                    icon="ImageIcon"
                    label="Chat background"
                    onPress={() => nav.open(nav => <ChatPage id={id} nav={nav} />)}
                    trailing={theme.chat.image ? 'On' : undefined}
                />
            </Design.TableRowGroup>

            <Design.TableRadioGroup
                description="What the theme doesn't change comes from this one."
                onChange={(base: string) =>
                    editor.set(
                        InfoPath,
                        'base',
                        base === FollowDiscord ? undefined : base,
                    )
                }
                title="Starts from"
                value={info.base ?? FollowDiscord}
            >
                <Design.TableRadioRow
                    label="The one that is chosen in Discord"
                    value={FollowDiscord}
                />
                {Object.entries(BaseLabels).map(([base, label]) => (
                    <Design.TableRadioRow key={base} label={label} value={base} />
                ))}
            </Design.TableRadioGroup>

            <Design.TableRowGroup title="About the theme">
                {infoRow('name', 'Name')}
                {infoRow('author', 'Made by')}
            </Design.TableRowGroup>

            <Design.TableRowGroup hasIcons>
                <Row
                    about="To send it to somebody, or to keep it"
                    icon="CopyIcon"
                    label="Copy the theme"
                    onPress={() => {
                        Clipboard.setString(code)
                        toast('Copied the code of the theme')
                    }}
                />
                <Row
                    icon="PaperPlusIcon"
                    label="Make a second one from it"
                    onPress={() => {
                        const name = quote(createName(getName(theme)))
                        save(
                            addTheme(setValue(code, InfoPath, 'name', name), [
                                ...editor.hosts,
                            ]).then(() => toast('Added a copy of the theme')),
                        )
                    }}
                />
                <Row
                    icon="TrashIcon"
                    label="Delete the theme"
                    onPress={() =>
                        confirm({
                            title: `Delete ${getName(theme)}?`,
                            content: "You can't undo this.",
                            action: 'Delete',
                            isDangerous: true,
                            onConfirm() {
                                nav.back()
                                save(deleteTheme(id))
                            },
                        })
                    }
                />
            </Design.TableRowGroup>
        </Screen>
    )
}

/** `My theme 2`, if there is a `My theme` already. */
export function createName(name: string): string {
    const names = getLibrary().themes.map(saved => compileSaved(saved).info.name)
    const start = name.replace(/ \d+$/, '').slice(0, 36)
    let next = name
    for (let i = 2; names.includes(next); i++) next = `${start} ${i}`
    return next
}
