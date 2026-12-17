import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { Design } from '@veylcord/discord/design'
import { useMemo } from 'react'
import { useLatest } from './model'
import { Swatch } from './ui'
import { openValue } from './ValueSheet'
import { checkValue, showValue } from './values'
import type { Path } from '../language/edit'
import type { Editor } from './model'
import type { ValueInfo } from './values'

/** Rows that show one value of a theme, and change it after a tap. */

interface RowProps {
    about?: string
    /** Nothing for rows without a color. */
    color?: string
    /** For rows in a list that moves, which don't know what is around them. */
    end?: boolean
    hasColor?: boolean
    icon?: string
    label: string
    /** For how many lines `about` has place. */
    lines?: number
    onPress(): void
    start?: boolean
    trailing?: string
}

/** Discord's rows take a while to draw, so this only draws one again if it looks different. */
export function Row({
    about,
    color,
    end,
    hasColor,
    icon,
    label,
    lines,
    onPress,
    start,
    trailing,
}: RowProps) {
    const press = useLatest(onPress)
    return useMemo(
        () => (
            <Design.TableRow
                arrow
                end={end}
                icon={
                    hasColor ? (
                        <Swatch color={color} />
                    ) : icon ? (
                        <TableRowAssetIcon name={icon} />
                    ) : undefined
                }
                label={label}
                onPress={press}
                start={start}
                subLabel={about}
                subLabelLineClamp={lines}
                trailing={
                    trailing ? (
                        <Design.TableRow.TrailingText text={trailing} />
                    ) : undefined
                }
            />
        ),
        [about, color, end, hasColor, icon, label, lines, press, start, trailing],
    )
}

interface ValueRowProps extends ValueInfo {
    about?: string
    editor: Editor
    end?: boolean
    label: string
    name: string
    path: Path
    start?: boolean
}

export function ValueRow({
    about,
    editor,
    end,
    label,
    name,
    path,
    start,
    ...info
}: ValueRowProps) {
    const { kind, own } = info
    const text = editor.get(path, name)
    const { mistake, result } =
        text === undefined
            ? { mistake: undefined, result: undefined }
            : checkValue(editor.theme, text, info)

    const shown =
        text === undefined
            ? own === undefined
                ? 'Not set'
                : showValue(own, kind)
            : mistake
              ? 'Has a mistake'
              : text
    const color = text === undefined ? own : (result ?? own)

    return (
        <Row
            about={text === undefined ? about : 'Changed by this theme'}
            color={typeof color === 'string' ? color : undefined}
            end={end}
            hasColor={kind.type === 'color'}
            label={label}
            lines={2}
            onPress={() =>
                openValue({
                    ...info,
                    title: label,
                    subtitle: about,
                    text,
                    code: editor.code,
                    theme: editor.theme,
                    onSave: value => editor.set(path, name, value),
                })
            }
            start={start}
            trailing={shorten(shown, 18)}
        />
    )
}

export const shorten = (text: string, length: number) =>
    text.length > length ? `${text.slice(0, length - 1)}…` : text

/** On, off, or however Discord has it. */
export function SwitchChoice({
    about,
    editor,
    labels,
    name,
    path,
    title,
}: {
    about?: string
    editor: Editor
    labels: { on: string; off: string }
    name: string
    path: Path
    title: string
}) {
    const text = editor.get(path, name)
    const value =
        text === 'true' || text === 'on'
            ? 'on'
            : text === 'false' || text === 'off'
              ? 'off'
              : 'discord'
    return (
        <Design.TableRadioGroup
            description={about}
            onChange={(next: string) =>
                editor.set(path, name, next === 'discord' ? undefined : next)
            }
            title={title}
            value={value}
        >
            <Design.TableRadioRow label="Like Discord has it" value="discord" />
            <Design.TableRadioRow label={labels.on} value="on" />
            <Design.TableRadioRow label={labels.off} value="off" />
        </Design.TableRadioGroup>
    )
}
