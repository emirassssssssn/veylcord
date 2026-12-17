import { Tokens } from '@veylcord/discord/common/tokens'
import { Design } from '@veylcord/discord/design'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import {
    useDeferredValue,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
} from 'react'
import { Pressable, ScrollView, TextInput, View } from 'react-native'
import { createLineFinder, MaxCodeLength } from '../language/syntax'
import { getLibrary } from '../library'
import GuidePage from './GuidePage'
import { checkCode, toast, useEditor, useLatest } from './model'
import { Screen } from './navigation'
import { Chips, confirm, RowStyle, useKeyboardOverlap } from './ui'
import type { Ref } from 'react'
import type { TextInput as TextInputType } from 'react-native'
import type { Problem } from '../language/syntax'
import type { Navigation } from './navigation'

/** Time without typing before the theme changes. */
const ApplyDelay = 900

const createEditorStyles = () => {
    const { colors, radii } = Tokens.default
    return Design.createStyles({
        field: {
            flex: 1,
            padding: 12,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: colors.BORDER_SUBTLE,
            backgroundColor: colors.BACKGROUND_BASE_LOWEST,
            color: colors.TEXT_DEFAULT,
            fontFamily: 'monospace',
            fontSize: 13,
            lineHeight: 19,
            textAlignVertical: 'top',
        },
        warning: { color: colors.TEXT_FEEDBACK_WARNING },
        mistake: { color: colors.TEXT_FEEDBACK_CRITICAL },
    })
}
let useStyles: ReturnType<typeof createEditorStyles> | undefined
const useEditorStyles = () => (useStyles ??= createEditorStyles())()

/** Pieces of code to put in, with the place where the writing goes on. */
const Snippets: Readonly<Record<string, string>> = {
    '{ }': '{\n    |\n}',
    ':  ;': ': |;',
    '$': '$|',
    '#': '#|',
    '*': '*|',
    colors: 'colors {\n    |\n}\n',
    palette: 'palette {\n    background: |;\n}\n',
    icons: 'icons {\n    |\n}\n',
    text: 'text {\n    |\n}\n',
    sizes: 'sizes {\n    |\n}\n',
    corners: 'corners {\n    |\n}\n',
    style: 'style "|" {\n    \n}\n',
    chat: 'chat {\n    image: url("|");\n}\n',
}
const SnippetNames = Object.keys(Snippets)

/** What the rest of the page can do with the text field. */
interface Field {
    insert(snippet: string): void
    select(start: number, end: number): void
    write(text: string): void
}

/**
 * The text field.
 *
 * Only this is drawn again for each letter, as the rest of the page would make the writing slow.
 */
function CodeField({
    onWrite,
    ref,
    start,
}: {
    /** Has to be the same function each time. */
    onWrite(text: string): void
    ref: Ref<Field>
    start: string
}) {
    const styles = useEditorStyles()
    const [code, setCode] = useState(start)
    const input = useRef<TextInputType>(null)
    const selection = useRef({ start: 0, end: 0 })
    /** Only while the code moves the cursor. The field does it by itself otherwise. */
    const [moved, setMoved] = useState<{ start: number; end: number }>()

    function write(text: string) {
        setCode(text)
        onWrite(text)
    }

    function select(start: number, end = start) {
        selection.current = { start, end }
        setMoved({ start, end })
        input.current?.focus()
    }

    function insert(snippet: string) {
        const { start, end } = selection.current
        const at = snippet.indexOf('|')
        const text = snippet.replace('|', '')
        // New blocks line up with the place that they get into
        const indent = /^[ \t]*/.exec(
            code.slice(code.lastIndexOf('\n', start - 1) + 1, start),
        )![0]
        const move = (part: string) => part.replace(/\n(?=.)/g, `\n${indent}`)
        const next = code.slice(0, start) + move(text) + code.slice(end)
        if (next.length > MaxCodeLength) return
        write(next)
        select(start + move(text.slice(0, at)).length)
    }

    useImperativeHandle(ref, () => ({ insert, select, write }))

    return (
        <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={MaxCodeLength}
            multiline
            onChangeText={write}
            onSelectionChange={event => {
                selection.current = event.nativeEvent.selection
                setMoved(undefined)
            }}
            ref={input}
            selection={moved}
            spellCheck={false}
            style={styles.field}
            value={code}
        />
    )
}

/** The theme as text. It changes while somebody writes, and is always saved. */
export default function CodePage({ id, nav }: { id: string; nav: Navigation }) {
    const editor = useEditor(id)
    const saved = editor?.code ?? ''
    const [first] = useState(saved)
    const [isWaiting, setWaiting] = useState(false)
    const [isChanged, setChanged] = useState(false)
    const [view, overlap] = useKeyboardOverlap()
    const field = useRef<Field>(null)

    /** What the text field has, which can be ahead of the theme. */
    const code = useRef(saved)
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

    const apply = useLatest(() => {
        if (timer.current === undefined) return
        clearTimeout(timer.current)
        timer.current = undefined
        setWaiting(false)
        // A theme that was deleted in the meantime stays deleted
        if (getLibrary().themes.some(theme => theme.id === id))
            editor?.edit(() => code.current)
    })
    useEffect(() => apply, [apply])

    const write = useLatest((text: string) => {
        code.current = text
        setWaiting(true)
        setChanged(text !== first)
        clearTimeout(timer.current)
        timer.current = setTimeout(apply, ApplyDelay)
    })
    const insert = useLatest((name: string) =>
        field.current?.insert(Snippets[name]!),
    )

    if (!editor) return null

    return (
        <Screen
            isList
            nav={nav}
            title="Code"
            top={
                <View style={RowStyle}>
                    <View style={{ flex: 1 }}>
                        {isWaiting ? (
                            <Status text="Writing…" />
                        ) : (
                            <MistakeCount code={saved} />
                        )}
                    </View>
                    <Design.Button
                        onPress={() =>
                            nav.open(nav => <GuidePage nav={nav} />)
                        }
                        size="sm"
                        text="Guide"
                        variant="secondary"
                    />
                    <Design.Button
                        onPress={() => {
                            Clipboard.setString(code.current)
                            toast('Copied the code of the theme')
                        }}
                        size="sm"
                        text="Copy"
                        variant="secondary"
                    />
                    <Design.Button
                        disabled={!isChanged}
                        onPress={() =>
                            confirm({
                                title: 'Undo everything?',
                                content:
                                    'The code gets back to how it was when you opened this page.',
                                action: 'Undo',
                                onConfirm: () => field.current?.write(first),
                            })
                        }
                        size="sm"
                        text="Undo"
                        variant="secondary"
                    />
                </View>
            }
        >
            <View
                collapsable={false}
                ref={view}
                style={{ flex: 1, gap: 12, paddingBottom: overlap }}
            >
                {!isWaiting && (
                    <Problems
                        code={saved}
                        onPress={({ start, end }) =>
                            field.current?.select(start, end)
                        }
                    />
                )}
                <CodeField onWrite={write} ref={field} start={first} />
                <Chips names={SnippetNames} onPress={insert} />
            </View>
        </Screen>
    )
}

/// MISTAKES

/** Nothing until the page is there, as it takes a moment to look for mistakes. */
function useProblems(code: string): Problem[] | undefined {
    const isReady = useDeferredValue(true, false)
    const latest = useDeferredValue(code)
    return useMemo(
        () => (isReady ? checkCode(latest).problems : undefined),
        [isReady, latest],
    )
}

const Status = ({ text }: { text: string }) => (
    <Design.Text color="text-muted" variant="text-sm/medium">
        {text}
    </Design.Text>
)

function MistakeCount({ code }: { code: string }) {
    const problems = useProblems(code)
    const count = problems?.filter(({ isWarning }) => !isWarning).length
    return (
        <Status
            text={
                count
                    ? `${count === 1 ? '1 mistake' : `${count} mistakes`}. Everything else works`
                    : 'Saved'
            }
        />
    )
}

function Problems({
    code,
    onPress,
}: {
    code: string
    onPress(problem: Problem): void
}) {
    const styles = useEditorStyles()
    const problems = useProblems(code)
    const getLine = useMemo(() => createLineFinder(code), [code])
    if (!problems?.length) return null

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 96, flexGrow: 0 }}
        >
            {problems.map((problem, i) => (
                <Pressable
                    accessibilityRole="button"
                    key={i}
                    onPress={() => onPress(problem)}
                    style={{ paddingVertical: 4 }}
                >
                    <Design.Text
                        style={
                            problem.isWarning ? styles.warning : styles.mistake
                        }
                        variant="text-sm/medium"
                    >
                        {`Line ${getLine(problem.start)}: ${problem.message}`}
                    </Design.Text>
                </Pressable>
            ))}
        </ScrollView>
    )
}
