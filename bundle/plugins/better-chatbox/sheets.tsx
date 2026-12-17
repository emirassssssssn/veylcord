import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { Design } from '@veylcord/discord/design'
import { useState } from 'react'
import { Image, Pressable, View } from 'react-native'
import {
    changeLayout,
    getAllButtons,
    getFullLayout,
    getUnusedButtons,
} from './buttons'
import { closeSheet, openSheet } from './fields'
import { getIcon, TextButtonIcons } from './icons'
import { canMove, findSide, hide, move, place, takeOut } from './layout'
import Preview from './Preview'
import {
    DefaultTextIcon,
    MaxTextButtons,
    readSettings,
    TextPrefix,
} from './settings'
import { updateSettings } from './store'
import type { ReactNode } from 'react'
import type { Side } from './layout'
import type { TextButton } from './settings'
import type { Storage } from './store'

const SheetKeys = { Button: 'BUTTON', Add: 'ADD', Text: 'TEXT' }

const Sheet = ({
    children,
    subtitle,
    title,
}: {
    children: ReactNode
    subtitle?: string
    title: string
}) => (
    <Design.ActionSheet
        header={
            <Design.BottomSheetTitleHeader subtitle={subtitle} title={title} />
        }
        keyboardShouldPersistTaps="handled"
        scrollable
    >
        <Design.Stack spacing={16} style={{ paddingVertical: 16 }}>
            {children}
        </Design.Stack>
    </Design.ActionSheet>
)

export const openButton = (storage: Storage, id: string) =>
    openSheet(SheetKeys.Button, ButtonSheet, { id, storage })

/** Moves or removes one button. Stays open, so it can be moved further. */
function ButtonSheet({ id, storage }: { id: string; storage: Storage }) {
    const settings = readSettings(storage.use())
    const info = getAllButtons(settings).find(button => button.id === id)
    if (!info) return <Sheet title="This button is gone">{null}</Sheet>

    const layout = getFullLayout(settings)
    const side = findSide(layout, id)
    const change = (next: Parameters<typeof changeLayout>[1]) =>
        updateSettings(storage, current => changeLayout(current, next))

    const textButton = settings.textButtons.find(button => button.id === id)
    // Others show up by themselves, so the settings have to remember that they shouldn't
    const isOwn = info.kind === 'quick' || info.kind === 'text'

    return (
        <Sheet subtitle={info.description} title={info.label}>
            <Preview settings={settings} />
            <Design.TableRowGroup hasIcons>
                <Design.TableRow
                    disabled={!canMove(layout, id, -1)}
                    icon={<TableRowAssetIcon name="ArrowLargeLeftIcon" />}
                    label="Move to the left"
                    onPress={() => change(current => move(current, id, -1))}
                />
                <Design.TableRow
                    disabled={!canMove(layout, id, 1)}
                    icon={<TableRowAssetIcon name="ArrowLargeRightIcon" />}
                    label="Move to the right"
                    onPress={() => change(current => move(current, id, 1))}
                />
                {textButton && (
                    <Design.TableRow
                        arrow
                        icon={<TableRowAssetIcon name="PencilIcon" />}
                        label="Edit"
                        onPress={() => {
                            closeSheet(SheetKeys.Button)
                            openTextButton(storage, textButton)
                        }}
                    />
                )}
                {side && (
                    <Design.TableRow
                        icon={
                            <TableRowAssetIcon
                                name="EyeSlashIcon"
                                variant="danger"
                            />
                        }
                        label="Take out of the bar"
                        onPress={() => {
                            change(current =>
                                isOwn
                                    ? takeOut(current, id)
                                    : hide(current, id),
                            )
                            closeSheet(SheetKeys.Button)
                        }}
                        variant="danger"
                    />
                )}
            </Design.TableRowGroup>
        </Sheet>
    )
}

export const openAdd = (storage: Storage, side: Side) =>
    openSheet(SheetKeys.Add, AddSheet, { side, storage })

function AddSheet({ side, storage }: { side: Side; storage: Storage }) {
    const settings = readSettings(storage.use())
    const buttons = getUnusedButtons(settings)

    return (
        <Sheet title={`Add to the ${side}`}>
            <Preview settings={settings} />
            <Design.TableRowGroup
                description="In a chat where you can't use a button, for example to start a poll, it doesn't show up."
                hasIcons
            >
                {buttons.map(({ description, icon, id, label }) => (
                    <Design.TableRow
                        icon={<TableRowAssetIcon name={icon} />}
                        key={id}
                        label={label}
                        onPress={() =>
                            updateSettings(storage, current =>
                                changeLayout(current, layout =>
                                    place(layout, id, side),
                                ),
                            )
                        }
                        subLabel={description}
                        subLabelLineClamp={2}
                    />
                ))}
                <Design.TableRow
                    arrow
                    disabled={settings.textButtons.length >= MaxTextButtons}
                    icon={<TableRowAssetIcon name="PencilIcon" />}
                    label="New text button"
                    onPress={() => {
                        closeSheet(SheetKeys.Add)
                        openTextButton(storage, undefined, side)
                    }}
                    subLabel="Writes a text of yours, such as a greeting"
                />
            </Design.TableRowGroup>
        </Sheet>
    )
}

/** @param button Nothing for a new one. */
export const openTextButton = (
    storage: Storage,
    button?: TextButton,
    side: Side = 'left',
) => openSheet(SheetKeys.Text, TextButtonSheet, { button, side, storage })

function TextButtonSheet({
    button,
    side,
    storage,
}: {
    button?: TextButton
    side: Side
    storage: Storage
}) {
    const [name, setName] = useState(button?.name ?? '')
    const [text, setText] = useState(button?.text ?? '')
    const [icon, setIcon] = useState(button?.icon ?? DefaultTextIcon)

    function save() {
        const id = button?.id ?? `${TextPrefix}${Date.now().toString(36)}`
        const saved: TextButton = { id, name: name.trim(), text, icon }

        updateSettings(storage, current => {
            const isKnown = current.textButtons.some(other => other.id === id)
            const next = {
                ...current,
                textButtons: isKnown
                    ? current.textButtons.map(other =>
                          other.id === id ? saved : other,
                      )
                    : [...current.textButtons, saved],
            }
            return isKnown
                ? next
                : changeLayout(next, layout => place(layout, id, side))
        })
        closeSheet(SheetKeys.Text)
    }

    function remove() {
        updateSettings(storage, current => ({
            ...changeLayout(current, layout => takeOut(layout, button!.id)),
            textButtons: current.textButtons.filter(
                other => other.id !== button!.id,
            ),
        }))
        closeSheet(SheetKeys.Text)
    }

    return (
        <Sheet
            subtitle="Writes the text into the text box. You still send it yourself."
            title={button ? 'Edit text button' : 'New text button'}
        >
            <Design.TextInput
                label="Name"
                maxLength={40}
                onChange={setName}
                placeholder="Greeting"
                value={name}
            />
            <Design.TextArea
                label="Text"
                maxLength={2000}
                onChange={setText}
                placeholder="Hello everyone!"
                value={text}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TextButtonIcons.map(choice => (
                    <IconChoice
                        icon={choice}
                        isChosen={choice === icon}
                        key={choice}
                        onPress={() => setIcon(choice)}
                    />
                ))}
            </View>
            <Design.Button
                disabled={!text.trim()}
                onPress={save}
                text="Save"
            />
            {button && (
                <Design.Button
                    onPress={remove}
                    text="Delete"
                    variant="destructive"
                />
            )}
        </Sheet>
    )
}

const IconChoice = ({
    icon,
    isChosen,
    onPress,
}: {
    icon: string
    isChosen: boolean
    onPress(): void
}) => (
    <Pressable
        accessibilityLabel={icon}
        accessibilityRole="button"
        accessibilityState={{ selected: isChosen }}
        onPress={onPress}
        style={{
            padding: 10,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: isChosen ? '#5865f2' : 'transparent',
        }}
    >
        <Image
            fadeDuration={0}
            source={getIcon(icon)}
            style={{ width: 24, height: 24, tintColor: '#8a8e96' }}
        />
    </Pressable>
)
