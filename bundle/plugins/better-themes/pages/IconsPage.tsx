import { getAssetIdByName } from '@veylcord/assets'
import { Design } from '@veylcord/discord/design'
import { useCallback, useMemo } from 'react'
import { Image, Pressable, useWindowDimensions, View } from 'react-native'
import { createLook, findIconRules } from '../engine/icons'
import {
    getValue,
    removeBlock,
    removeValue,
    setValue,
} from '../language/edit'
import { parseUrl } from '../language/evaluate'
import { IconKinds } from '../language/kinds'
import { isPattern } from '../language/match'
import { getIconsOf, toIconBlock } from './icon-edits'
import { useIconNames } from './icon-names'
import { Changed, SearchScreen, sortNames } from './lists'
import { getColor, useEditor, useLatest } from './model'
import { Loading, Screen } from './navigation'
import { Row, ValueRow } from './rows'
import { openText } from './ValueSheet'
import type { ImageStyle } from 'react-native'
import type { CompiledTheme } from '../language/theme'
import type { Editor } from './model'
import type { Navigation } from './navigation'

interface PageProps {
    id: string
    nav: Navigation
}

/** The new icons are like `StarIcon`, and the older ones like `ic_star`. */
const isIcon = (name: string) =>
    /Icon(-\w+)?$|^ic(on)?[_-]|[_-]icon/.test(name)

const Icons = 'Icons'
const Others = 'Other pictures'

const IconColor = { type: 'color' } as const
const IconsPath = [['icons']]
/** The color of most icons. */
const OwnColor = 'INTERACTIVE_ICON_DEFAULT'

/// DRAWING

/** An icon the way the theme has it, also while the theme is off. */
function IconPreview({
    name,
    size,
    theme,
}: {
    name: string
    size: number
    theme: CompiledTheme
}) {
    const rules = findIconRules(theme.icons, name)
    const picture = rules.filter(rule => rule.image).at(-1)?.image?.(undefined)
    const hasUrl = picture !== undefined && 'url' in picture
    const iconName = picture && 'icon' in picture ? picture.icon : name

    const own = /Icon(-primary)?$/.test(name)
        ? getColor(theme, OwnColor)
        : undefined
    const look = rules.length ? createLook(rules)(own) : undefined
    const color = look?.tintColor === undefined ? own : look.tintColor

    const style: ImageStyle = { width: size, height: size }
    if (color && !hasUrl) style.tintColor = color
    if (look?.transform)
        style.transform = look.transform as ImageStyle['transform']
    if (look?.opacity !== undefined)
        // A hidden one still has to be there to tap on it
        style.opacity = Math.max(look.opacity, 0.15)

    const source = hasUrl
        ? { uri: picture.url }
        : (getAssetIdByName(iconName, 'png') ?? getAssetIdByName(iconName))
    return source === undefined ? (
        <View style={{ width: size, height: size }} />
    ) : (
        <Image resizeMode="contain" source={source} style={style} />
    )
}

/// ALL ICONS

function IconCell({
    columns,
    isChanged,
    name,
    onPress,
    theme,
}: {
    columns: number
    isChanged: boolean
    name: string
    onPress(): void
    theme: CompiledTheme
}) {
    const press = useLatest(onPress)
    return useMemo(
        () => (
            <Pressable
                accessibilityLabel={name}
                accessibilityRole="button"
                onPress={press}
                style={{
                    width: `${100 / columns}%`,
                    alignItems: 'center',
                    gap: 8,
                    paddingHorizontal: 4,
                    paddingVertical: 12,
                }}
            >
                <IconPreview name={name} size={28} theme={theme} />
                <Design.Text
                    color={isChanged ? 'text-brand' : 'text-muted'}
                    lineClamp={2}
                    style={{ textAlign: 'center' }}
                    variant="text-xxs/medium"
                >
                    {name.replace(/Icon$|^ic[_-]/g, '')}
                </Design.Text>
            </Pressable>
        ),
        [columns, isChanged, name, press, theme],
    )
}

/** Every picture that is part of Discord. */
export default function IconsPage({
    id,
    nav,
    onChoose,
}: PageProps & {
    /** Chooses one instead of changing it. */
    onChoose?(name: string): void
}) {
    const editor = useEditor(id)
    const icons = useIconNames()
    const { width } = useWindowDimensions()
    const columns = Math.max(3, Math.floor(width / 96))

    const code = editor?.code ?? ''
    /** Those that have a name in the code. Patterns have their place there. */
    const changed = useMemo(
        () =>
            new Set(
                sortNames([...getIconsOf(code)].filter(name => !isPattern(name))),
            ),
        [code],
    )
    const getNames = useCallback(
        (group: string) =>
            group === Changed
                ? [...changed]
                : [...(icons ?? [])].filter(
                      name => isIcon(name) === (group === Icons),
                  ),
        [changed, icons],
    )

    const open = useLatest((name: string) =>
        onChoose
            ? onChoose(name)
            : nav.open(nav => <IconPage id={id} name={name} nav={nav} />),
    )
    const theme = editor?.theme
    const renderRow = useCallback(
        (name: string) => (
            <IconCell
                columns={columns}
                isChanged={changed.has(name)}
                name={name}
                onPress={() => open(name)}
                theme={theme!}
            />
        ),
        [changed, columns, open, theme],
    )

    const isChoosing = onChoose !== undefined
    const groups = useMemo(
        () => (isChoosing ? [Icons, Others] : [Icons, Others, Changed]),
        [isChoosing],
    )
    const header = useMemo(
        () =>
            editor && !isChoosing ? (
                <View style={{ paddingBottom: 12 }}>
                    <ValueRow
                        about="For icons without a color of their own below"
                        editor={editor}
                        end
                        kind={IconColor}
                        label="Color of all icons"
                        name="*"
                        own={getColor(editor.theme, OwnColor)}
                        path={IconsPath}
                        start
                    />
                </View>
            ) : null,
        [editor, isChoosing],
    )
    if (!editor) return null

    return (
        <SearchScreen
            columns={columns}
            empty={group =>
                group === Changed
                    ? 'This theme changes no single icon yet.'
                    : 'There is no icon with this name.'
            }
            getNames={getNames}
            groups={groups}
            header={header}
            loading={icons ? undefined : <Loading />}
            nav={nav}
            renderRow={renderRow}
            title={isChoosing ? 'Choose an icon' : 'Icons'}
        />
    )
}

/// ONE ICON

/** A short `StarIcon: #fa0;` becomes a block, so it has place for more. */
function createIconEditor(editor: Editor, name: string): Editor {
    const { theme } = editor
    const block = toIconBlock(editor.code, name, theme)
    return {
        ...editor,
        get: (path, prop) => getValue(block, path, prop),
        set: (path, prop, value) =>
            editor.edit(code => {
                const block = toIconBlock(code, name, theme)
                return value === undefined
                    ? removeValue(block, path, prop)
                    : setValue(block, path, prop, value)
            }),
    }
}

function IconPage({ id, name, nav }: PageProps & { name: string }) {
    const editor = useEditor(id)
    const iconEditor = useMemo(
        () => editor && createIconEditor(editor, name),
        [editor, name],
    )
    if (!editor || !iconEditor) return null

    const { theme } = editor
    const path = [['icons'], [name]]
    const image = iconEditor.get(path, 'image')
    const isChanged = getIconsOf(editor.code).has(name)

    return (
        <Screen nav={nav} title={name}>
            <View style={{ alignItems: 'center', padding: 24 }}>
                <IconPreview name={name} size={72} theme={theme} />
            </View>
            <Design.TableRowGroup
                description="A picture from a link has its own colors, unless you choose one. Messages in a chat draw some of their icons on their own, so not every icon changes there."
                title="Picture"
            >
                <Row
                    icon="GridSquareIcon"
                    label="Use another icon"
                    onPress={() =>
                        nav.open(nav => (
                            <IconsPage
                                id={id}
                                nav={nav}
                                onChoose={icon => {
                                    iconEditor.set(
                                        path,
                                        'image',
                                        icon === name
                                            ? undefined
                                            : `icon(${JSON.stringify(icon)})`,
                                    )
                                    nav.back()
                                }}
                            />
                        ))
                    }
                />
                <Row
                    icon="LinkIcon"
                    label="Use a picture from a link"
                    onPress={() =>
                        openPicture(theme, image, url =>
                            iconEditor.set(path, 'image', url),
                        )
                    }
                />
                {image !== undefined && (
                    <Row
                        icon="RetryIcon"
                        label="Use its own picture"
                        onPress={() =>
                            iconEditor.set(path, 'image', undefined)
                        }
                    />
                )}
            </Design.TableRowGroup>
            <Design.TableRowGroup title="Look">
                <ValueRow
                    about="none shows the colors that the picture has"
                    editor={iconEditor}
                    kind={IconColor}
                    label="Color"
                    name="color"
                    own={getColor(theme, OwnColor)}
                    path={path}
                    words={['none']}
                />
                <ValueRow
                    editor={iconEditor}
                    kind={IconKinds.scale}
                    label="Size"
                    name="scale"
                    own={1}
                    path={path}
                />
                <ValueRow
                    about="In degrees"
                    editor={iconEditor}
                    kind={IconKinds.rotate}
                    label="Turned"
                    name="rotate"
                    own={0}
                    path={path}
                />
                <ValueRow
                    editor={iconEditor}
                    kind={IconKinds.opacity}
                    label="Opacity"
                    name="opacity"
                    own={1}
                    path={path}
                />
                {(['flip', 'hidden'] as const).map(prop => (
                    <Design.TableSwitchRow
                        key={prop}
                        label={prop === 'flip' ? 'Mirrored' : 'Hidden'}
                        onValueChange={isOn =>
                            iconEditor.set(path, prop, isOn ? 'true' : undefined)
                        }
                        subLabel={
                            prop === 'hidden'
                                ? 'Its button stays, and still works'
                                : undefined
                        }
                        value={iconEditor.get(path, prop) === 'true'}
                    />
                ))}
            </Design.TableRowGroup>
            {isChanged && (
                <Design.Button
                    onPress={() =>
                        editor.edit(code =>
                            removeBlock(
                                removeValue(code, IconsPath, name),
                                path,
                            ),
                        )
                    }
                    text="Take it out of the theme"
                    variant="secondary"
                />
            )}
        </Screen>
    )
}

/** Asks for a picture from the internet. */
export function openPicture(
    theme: CompiledTheme,
    current: string | undefined,
    onSave: (value: string) => void,
) {
    const value = current ? theme.read(current).value : undefined
    const url =
        value?.type === 'picture' && 'url' in value.picture
            ? value.picture.url
            : ''
    openText({
        title: 'Picture from a link',
        text: url,
        placeholder: 'https://',
        about: 'Has to start with https:// and lead to the picture itself. Discord loads it from that site each time, after you allowed the site.',
        check: text =>
            parseUrl(text) ? undefined : 'This is not a link to a picture',
        onSave: text => onSave(`url(${JSON.stringify(text)})`),
    })
}
