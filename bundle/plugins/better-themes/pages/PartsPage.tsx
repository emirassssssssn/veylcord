import { Design } from '@veylcord/discord/design'
import { useCallback, useMemo, useState } from 'react'
import { View } from 'react-native'
import { getBlockNames, getValues, removeBlock } from '../language/edit'
import { isPattern } from '../language/match'
import { StyleProps, toPropName } from '../language/style-props'
import {
    getMark,
    getPartPaths,
    getPartStyles,
    isRuntimeConnected,
    setMark,
} from '../runtime'
import { All, Changed, List, SearchScreen } from './lists'
import { useEditor, useLookChanges } from './model'
import { Screen } from './navigation'
import { Row, shorten, ValueRow } from './rows'
import { Hint } from './ui'
import type { Style } from '../engine/styles'
import type { Navigation } from './navigation'

interface PageProps {
    id: string
    nav: Navigation
}

const Groups: Record<string, RegExp> = {
    Chat: /chat|message|reaction|emoji|gif|sticker/i,
    Servers: /guild|channel/i,
    Profiles: /profile|user/i,
    Voice: /voice|call|video|stage/i,
    Settings: /setting/i,
    Design: /^design\//,
}
const GroupNames = [All, Changed, ...Object.keys(Groups)]

const getFileName = (path: string) =>
    path
        .split('/')
        .at(-1)!
        .replace(/(\.native)?\.\w+$/, '')
const getFolder = (path: string) =>
    path.split('/').slice(0, -1).join('/').replace('/native', '')

/// ALL PARTS

/** Every file of Discord that has styles, and was on the screen. */
export default function PartsPage({ id, nav }: PageProps) {
    const editor = useEditor(id)
    const [seen, setSeen] = useState(getPartPaths)

    const code = editor?.code ?? ''
    const changed = useMemo(
        () =>
            new Set(
                getBlockNames(code, []).flatMap(([section, ...paths]) =>
                    section === 'style' ? paths : [],
                ),
            ),
        [code],
    )
    const getNames = useCallback(
        (group: string) => {
            const paths = [...new Set([...seen, ...changed])].filter(
                path => !isPattern(path),
            )
            if (group === All) return paths
            return paths.filter(path =>
                group === Changed
                    ? changed.has(path)
                    : Groups[group]!.test(path),
            )
        },
        [changed, seen],
    )
    const renderRow = useCallback(
        (path: string, place: object) => (
            <Row
                {...place}
                about={
                    changed.has(path)
                        ? 'Changed by this theme'
                        : getFolder(path)
                }
                label={getFileName(path)}
                lines={1}
                onPress={() =>
                    nav.open(nav => <PartPage id={id} nav={nav} path={path} />)
                }
            />
        ),
        [changed, id, nav],
    )
    const header = useMemo(
        () => (
            <View style={{ gap: 12, paddingBottom: 12 }}>
                <Hint>
                    Each part is one file of Discord. Those that were on the
                    screen last come first, so open a page in Discord once to
                    find its parts here.
                </Hint>
                <Design.Button
                    onPress={() => setSeen(getPartPaths())}
                    size="sm"
                    text="Look again"
                    variant="secondary"
                />
            </View>
        ),
        [],
    )
    if (!editor) return null

    return (
        <SearchScreen
            empty={group =>
                !isRuntimeConnected()
                    ? 'The parts show up here after Discord restarts.'
                    : group === Changed
                      ? 'This theme changes no single part yet.'
                      : 'There is no such part yet. Open its page in Discord once, then come back.'
            }
            getNames={getNames}
            groups={GroupNames}
            header={header}
            nav={nav}
            renderRow={renderRow}
            title="Parts"
        />
    )
}

/// ONE PART

function PartPage({ id, nav, path }: PageProps & { path: string }) {
    const editor = useEditor(id)
    useLookChanges()

    const code = editor?.code ?? ''
    const own = useMemo(() => getPartStyles(path) ?? {}, [path])
    const changed = useMemo(
        () => new Set(getBlockNames(code, [['style', path]]).flat()),
        [code, path],
    )
    const keys = useMemo(
        () =>
            [...new Set([...Object.keys(own), ...changed])].filter(
                key => !isPattern(key),
            ),
        [changed, own],
    )

    const mark = getMark()
    const marked = mark?.path === path ? mark.key : undefined
    const renderRow = useCallback(
        (key: string, place: object) => (
            <Row
                {...place}
                about={
                    changed.has(key)
                        ? 'Changed by this theme'
                        : describe(own[key])
                }
                label={key}
                onPress={() =>
                    nav.open(nav => (
                        <StylePage id={id} nav={nav} path={path} styleKey={key} />
                    ))
                }
                trailing={marked === key ? 'Marked' : undefined}
            />
        ),
        [changed, id, marked, nav, own, path],
    )
    const header = useMemo(
        () => (
            <View style={{ gap: 12, paddingBottom: 12 }}>
                <Hint>{path}</Hint>
                <Hint>
                    Not sure what is what? Open one, and mark it. It is pink in
                    Discord then.
                </Hint>
            </View>
        ),
        [path],
    )
    const edit = editor?.edit
    const footer = useMemo(
        () =>
            changed.size ? (
                <View style={{ paddingTop: 24 }}>
                    <Design.Button
                        onPress={() =>
                            edit?.(code => removeBlock(code, [['style', path]]))
                        }
                        text="Take all of it out of the theme"
                        variant="secondary"
                    />
                </View>
            ) : null,
        [changed, edit, path],
    )
    if (!editor) return null

    return (
        <Screen isList nav={nav} title={getFileName(path)}>
            <List
                footer={footer}
                header={header}
                names={keys}
                renderRow={renderRow}
            />
        </Screen>
    )
}

const describe = (style: Style | undefined) =>
    shorten(Object.keys(style ?? {}).join(', '), 60) || 'Empty'

/// ONE STYLE

function StylePage({
    id,
    nav,
    path,
    styleKey,
}: PageProps & { path: string; styleKey: string }) {
    const editor = useEditor(id)
    useLookChanges()
    if (!editor) return null

    const block = [['style', path], [styleKey]]
    const own: Style = getPartStyles(path)?.[styleKey] ?? {}
    /** The names as the code has them, which can also be `background-color`. */
    const written = new Map(
        Object.keys(getValues(editor.code, block)).map(name => [
            toPropName(name),
            name,
        ]),
    )
    const props = [...new Set([...Object.keys(own), ...written.keys()])]
    const known = props.filter(prop => Object.hasOwn(StyleProps, prop))
    const others = props.filter(prop => !Object.hasOwn(StyleProps, prop))

    const mark = getMark()
    const isMarked = mark?.path === path && mark.key === styleKey

    const row = (prop: string) => (
        <ValueRow
            editor={editor}
            key={prop}
            kind={StyleProps[prop]!}
            label={prop}
            name={written.get(prop) ?? prop}
            own={own[prop]}
            path={block}
        />
    )

    return (
        <Screen nav={nav} title={styleKey}>
            <Hint>{path}</Hint>
            <Design.TableRowGroup>
                <Design.TableSwitchRow
                    label="Mark it in Discord"
                    onValueChange={isOn =>
                        setMark(isOn ? { path, key: styleKey } : null)
                    }
                    subLabel="Paints it pink until you turn this off, so you can see where it is"
                    value={isMarked}
                />
            </Design.TableRowGroup>
            <Design.TableRowGroup
                description={
                    others.length
                        ? `A theme can't change ${others.join(', ')} here.`
                        : undefined
                }
                title="Style"
            >
                {known.map(row)}
                <Row
                    icon="PlusLargeIcon"
                    label="Add something"
                    onPress={() =>
                        nav.open(nav => (
                            <AddStylePage
                                block={block}
                                id={id}
                                nav={nav}
                                there={known}
                            />
                        ))
                    }
                />
            </Design.TableRowGroup>
        </Screen>
    )
}

function AddStylePage({
    block,
    id,
    nav,
    there,
}: PageProps & { block: string[][]; there: string[] }) {
    const editor = useEditor(id)
    const getNames = useCallback(
        () => Object.keys(StyleProps).filter(prop => !there.includes(prop)),
        [there],
    )
    const renderRow = useCallback(
        (prop: string, place: object) => (
            <ValueRow
                {...place}
                editor={editor!}
                kind={StyleProps[prop]!}
                label={prop}
                name={prop}
                path={block}
            />
        ),
        [block, editor],
    )
    if (!editor) return null

    return (
        <SearchScreen
            empty={() => 'There is no style like this.'}
            getNames={getNames}
            nav={nav}
            renderRow={renderRow}
            title="Add something"
        />
    )
}
