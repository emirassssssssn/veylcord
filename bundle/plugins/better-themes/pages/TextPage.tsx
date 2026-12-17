import { Design } from '@veylcord/discord/design'
import { useCallback, useMemo } from 'react'
import { getBlockNames } from '../language/edit'
import { TextKinds, VariantKinds } from '../language/kinds'
import { getTextStyles } from '../runtime'
import { List } from './lists'
import { useEditor } from './model'
import { Screen } from './navigation'
import { Row, SwitchChoice, ValueRow } from './rows'
import { Hint } from './ui'
import type { TextStyle } from '../engine/text'
import type { Editor } from './model'
import type { Navigation } from './navigation'

interface PageProps {
    id: string
    nav: Navigation
}

const TextPath = [['text']]

/** The font, and the size of all texts. */
export default function TextPage({ id, nav }: PageProps) {
    const editor = useEditor(id)
    const styles = getTextStyles()
    const names = useMemo(() => Object.keys(styles), [styles])

    const code = editor?.code ?? ''
    const changed = useMemo(
        () => new Set(getBlockNames(code, TextPath).flat()),
        [code],
    )
    const renderRow = useCallback(
        (name: string, place: object) => (
            <Row
                {...place}
                about={
                    changed.has(name)
                        ? 'Changed by this theme'
                        : describe(styles[name]!)
                }
                label={name}
                onPress={() =>
                    nav.open(nav => (
                        <VariantPage id={id} name={name} nav={nav} />
                    ))
                }
            />
        ),
        [changed, id, nav, styles],
    )
    const header = useMemo(
        () => editor && <AllTexts editor={editor} />,
        [editor],
    )
    if (!editor) return null

    return (
        <Screen isList nav={nav} title="Fonts and texts">
            <List
                empty={
                    <Hint>
                        The kinds of text show up here after Discord restarts.
                    </Hint>
                }
                header={header}
                names={names}
                renderRow={renderRow}
            />
        </Screen>
    )
}

const AllTexts = ({ editor }: { editor: Editor }) => (
    <Design.Stack spacing={24} style={{ paddingBottom: 12 }}>
        <Design.TableRowGroup
            description="Messages in a chat are drawn by another part of the app, which keeps Discord's font. Discord has its own setting for their size."
            title="All texts"
        >
            <ValueRow
                about="A font of your phone"
                editor={editor}
                kind={TextKinds.family}
                label="Font"
                name="family"
                path={TextPath}
            />
            <ValueRow
                about="For code and numbers in a row"
                editor={editor}
                kind={TextKinds['code-family']}
                label="Font for code"
                name="code-family"
                path={TextPath}
            />
            <ValueRow
                about="All texts get bigger or smaller together"
                editor={editor}
                kind={TextKinds.scale}
                label="Size"
                name="scale"
                own={1}
                path={TextPath}
            />
            <ValueRow
                editor={editor}
                kind={TextKinds['letter-spacing']}
                label="Space between letters"
                name="letter-spacing"
                own={0}
                path={TextPath}
            />
        </Design.TableRowGroup>
        <Hint>Or only one kind of text:</Hint>
    </Design.Stack>
)

const describe = ({ fontFamily, fontSize }: TextStyle) =>
    [fontFamily?.split(',')[0], fontSize].filter(Boolean).join(', ')

function VariantPage({ id, name, nav }: PageProps & { name: string }) {
    const editor = useEditor(id)
    if (!editor) return null

    const path = [['text'], [name]]
    const own: TextStyle = getTextStyles()[name] ?? {}
    return (
        <Screen nav={nav} title={name}>
            <Design.TableRowGroup title="Look">
                <ValueRow
                    editor={editor}
                    kind={VariantKinds.size}
                    label="Size"
                    name="size"
                    own={own.fontSize}
                    path={path}
                />
                <ValueRow
                    editor={editor}
                    kind={VariantKinds['line-height']}
                    label="Height of a line"
                    name="line-height"
                    own={own.lineHeight}
                    path={path}
                />
                <ValueRow
                    editor={editor}
                    kind={VariantKinds['letter-spacing']}
                    label="Space between letters"
                    name="letter-spacing"
                    own={own.letterSpacing ?? 0}
                    path={path}
                />
                <ValueRow
                    editor={editor}
                    kind={VariantKinds.family}
                    label="Font"
                    name="family"
                    path={path}
                />
            </Design.TableRowGroup>
            <SwitchChoice
                editor={editor}
                labels={{ on: 'Only big letters', off: 'Normal letters' }}
                name="uppercase"
                path={path}
                title="Letters"
            />
        </Screen>
    )
}
