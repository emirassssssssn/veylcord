import { Design } from '@veylcord/discord/design'
import { useCallback, useMemo } from 'react'
import { getValues } from '../language/edit'
import { isPattern } from '../language/match'
import { getColorTables } from '../runtime'
import { All, Changed, SearchScreen, sortNames } from './lists'
import { getColor, useEditor } from './model'
import { ValueRow } from './rows'
import type { Navigation } from './navigation'

const Groups = {
    colors: [
        All,
        Changed,
        'BACKGROUND',
        'TEXT',
        'ICON',
        'BORDER',
        'CONTROL',
        'CHAT',
        'MESSAGE',
        'MENTION',
        'INPUT',
        'CARD',
        'MOBILE',
        'BADGE',
        'STATUS',
        'VOICE',
        'SWITCH',
        'REACTION',
        'PROFILE',
    ],
    raw: [
        All,
        Changed,
        'NEUTRAL',
        'BLURPLE',
        'GREEN_NEW',
        'RED_NEW',
        'YELLOW_NEW',
        'ORANGE_NEW',
        'BLUE_NEW',
        'TEAL_NEW',
        'PINK',
        'OPACITY',
        'PREMIUM',
        'GRADIENT',
    ],
} as const

/** Raw colors that themes made for themselves. */
const ThemeColors = /^(VEYLCORD|BETTER_THEMES)_/

const ColorKind = { type: 'color' } as const

const sorted = new WeakMap<object, string[]>()

/** The names stay in this order until Discord has other colors. */
function getNames(table: object) {
    let names = sorted.get(table)
    if (!names) {
        names = sortNames(
            Object.keys(table).filter(name => !ThemeColors.test(name)),
        )
        sorted.set(table, names)
    }
    return names
}

/** Every color of Discord, by the name that its code uses. */
export default function ColorsPage({
    id,
    nav,
    section,
}: {
    id: string
    nav: Navigation
    section: keyof typeof Groups
}) {
    const editor = useEditor(id)
    const { raw, semantic } = getColorTables()
    const table = section === 'raw' ? raw : semantic

    const code = editor?.code ?? ''
    const path = useMemo(() => [[section]], [section])
    const own = useMemo(() => getValues(code, path), [code, path])
    const patterns = Object.keys(own).filter(isPattern).join(', ')

    const getGroup = useCallback(
        (group: string) => {
            const names = getNames(table)
            if (group === All) return names
            return names.filter(name =>
                group === Changed
                    ? Object.hasOwn(own, name)
                    : name.includes(group),
            )
        },
        [own, table],
    )
    const renderRow = useCallback(
        (name: string, place: object) => (
            <ValueRow
                {...place}
                editor={editor!}
                kind={ColorKind}
                label={name}
                name={name}
                own={getColor(editor!.theme, name)}
                path={path}
            />
        ),
        [editor, path],
    )
    const header = useMemo(
        () =>
            patterns ? (
                <Design.Text
                    color="text-muted"
                    style={{ paddingBottom: 12 }}
                    variant="text-sm/medium"
                >
                    {`The code also changes ${patterns}.`}
                </Design.Text>
            ) : null,
        [patterns],
    )
    if (!editor) return null

    return (
        <SearchScreen
            empty={group =>
                group === Changed
                    ? 'This theme has no color of its own here yet.'
                    : 'There is no color with this name.'
            }
            getNames={getGroup}
            groups={Groups[section]}
            header={header}
            nav={nav}
            renderRow={renderRow}
            title={section === 'raw' ? 'Raw colors' : 'Colors'}
        />
    )
}
