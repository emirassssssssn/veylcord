import { Design } from '@veylcord/discord/design'
import { useCallback, useMemo } from 'react'
import { Corners } from '../language/compile'
import { getValues } from '../language/edit'
import { CornerKind, LayoutKinds, SizeKind } from '../language/kinds'
import { getSizes } from '../runtime'
import { All, Changed, SearchScreen } from './lists'
import { useEditor } from './model'
import { Screen } from './navigation'
import { SwitchChoice, ValueRow } from './rows'
import type { Navigation } from './navigation'

interface PageProps {
    id: string
    nav: Navigation
}

const CornerNames: Record<string, string> = {
    xs: 'Very small parts, such as tags',
    sm: 'Small parts, such as small buttons',
    md: 'Cards and rows',
    lg: 'Groups and big cards',
    xl: 'Sheets',
    xxl: 'Very big parts',
    round: 'Circles and pills',
}

/** What gives Discord its shape, apart from single parts. */
export function ShapePage({ id, nav }: PageProps) {
    const editor = useEditor(id)
    if (!editor) return null

    return (
        <Screen nav={nav} title="Corners and spaces">
            <Design.TableRowGroup
                description="Discord has seven sizes for its corners, and uses them everywhere."
                title="Corners"
            >
                {Object.entries(Corners).map(([name, own]) => (
                    <ValueRow
                        about={CornerNames[name]}
                        editor={editor}
                        key={name}
                        kind={CornerKind}
                        label={name}
                        name={name}
                        own={own}
                        path={[['corners']]}
                    />
                ))}
                <ValueRow
                    about="For those above that have no value, apart from circles"
                    editor={editor}
                    kind={CornerKind}
                    label="All others"
                    name="*"
                    path={[['corners']]}
                />
            </Design.TableRowGroup>
            <Design.TableRowGroup title="Spaces">
                <ValueRow
                    about="Less puts more on the screen. Parts with a fixed size can get too narrow below 75%"
                    editor={editor}
                    kind={LayoutKinds.spacing}
                    label="Space between and inside of parts"
                    name="spacing"
                    own={1}
                    path={[['layout']]}
                />
            </Design.TableRowGroup>
            <SwitchChoice
                editor={editor}
                labels={{ on: 'With shadows', off: 'Without shadows' }}
                name="shadows"
                path={[['layout']]}
                title="Shadows"
            />
        </Screen>
    )
}

const SizesPath = [['sizes']]

/** Some sizes depend on the look that Discord has. This is the usual one. */
const Context = { enabledExperiments: [], density: 'default', theme: 'darker' }

/** Those that a theme can change. Others are words or lists. */
function readSizes() {
    const engine = getSizes()
    const sizes = new Map<string, number>()
    for (const name of engine?.names ?? [])
        try {
            const size = engine?.getDiscordSize(name, Context)
            if (size !== undefined) sizes.set(name, size)
        } catch {
            // Needs something that isn't there yet
        }
    return sizes
}

/** Every size that has a name in Discord's code. */
export default function SizesPage({ id, nav }: PageProps) {
    const editor = useEditor(id)
    const sizes = useMemo(readSizes, [])
    const groups = useMemo(
        () => [
            All,
            Changed,
            ...new Set([...sizes.keys()].map(name => name.split('.')[0]!)),
        ],
        [sizes],
    )

    const code = editor?.code ?? ''
    const own = useMemo(() => getValues(code, SizesPath), [code])
    const getNames = useCallback(
        (group: string) => {
            const names = [...sizes.keys()]
            if (group === All) return names
            return names.filter(name =>
                group === Changed
                    ? Object.hasOwn(own, name)
                    : name.startsWith(`${group}.`),
            )
        },
        [own, sizes],
    )
    const renderRow = useCallback(
        (name: string, place: object) => (
            <ValueRow
                {...place}
                editor={editor!}
                kind={SizeKind}
                label={name}
                name={name}
                own={sizes.get(name)}
                path={SizesPath}
            />
        ),
        [editor, sizes],
    )
    if (!editor) return null

    return (
        <SearchScreen
            empty={group =>
                !sizes.size
                    ? 'The sizes show up here after Discord restarts.'
                    : group === Changed
                      ? 'This theme changes no size yet.'
                      : 'There is no size like this.'
            }
            getNames={getNames}
            groups={groups}
            nav={nav}
            renderRow={renderRow}
            title="Sizes"
        />
    )
}
