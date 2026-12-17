import { Design } from '@veylcord/discord/design'
import { ChatFits } from '../language/compile'
import { ChatKinds } from '../language/kinds'
import { openPicture } from './IconsPage'
import { useEditor } from './model'
import { Screen } from './navigation'
import { Row, ValueRow } from './rows'
import { SitesGroup } from './sites'
import type { Navigation } from './navigation'

const FitLabels: Record<(typeof ChatFits)[number], string> = {
    cover: 'Fills the chat',
    contain: 'Shows all of it',
    stretch: 'Stretched',
    center: 'In the middle, at its own size',
    repeat: 'Next to each other, like tiles',
}

/** A picture behind the messages. */
export default function ChatPage({
    id,
    nav,
}: {
    id: string
    nav: Navigation
}) {
    const editor = useEditor(id)
    if (!editor) return null

    const path = [['chat']]
    const image = editor.get(path, 'image')
    const { chat } = editor.theme

    return (
        <Screen nav={nav} title="Chat background">
            <Design.TableRowGroup title="Picture">
                <Row
                    about={chat.image ?? 'None yet'}
                    icon="ImageIcon"
                    label="Link to a picture"
                    onPress={() =>
                        openPicture(editor.theme, image, url =>
                            editor.set(path, 'image', url),
                        )
                    }
                />
                {image !== undefined && (
                    <Row
                        icon="TrashIcon"
                        label="Remove the picture"
                        onPress={() => editor.set(path, 'image', undefined)}
                    />
                )}
            </Design.TableRowGroup>
            <SitesGroup editor={editor} />
            <Design.TableRowGroup title="Look">
                <ValueRow
                    about="How much of the chat's own color lies over the picture. More makes messages easier to read"
                    editor={editor}
                    kind={ChatKinds.dim}
                    label="Covered"
                    name="dim"
                    own={0.5}
                    path={path}
                />
                <ValueRow
                    editor={editor}
                    kind={ChatKinds.blur}
                    label="Blurred"
                    name="blur"
                    own={0}
                    path={path}
                />
            </Design.TableRowGroup>
            <Design.TableRadioGroup
                onChange={(fit: string) => editor.set(path, 'fit', fit)}
                title="Size"
                value={chat.fit ?? 'cover'}
            >
                {ChatFits.map(fit => (
                    <Design.TableRadioRow
                        key={fit}
                        label={FitLabels[fit]}
                        value={fit}
                    />
                ))}
            </Design.TableRadioGroup>
        </Screen>
    )
}
