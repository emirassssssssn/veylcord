import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { ActionSheetActionCreators } from '@veylcord/discord/actions'
import { Design } from '@veylcord/discord/design'

export interface Attachment {
    id?: string
    filename?: string
    url?: string
    content_type?: string | null
}

export interface Message {
    attachments?: Attachment[]
    /** The messages that this one forwards. */
    messageSnapshots?: { message?: Message }[]
}

/** The files in a message, and in the ones that it forwards. */
export const getFiles = ({ attachments, messageSnapshots }: Message) => [
    ...(attachments ?? []),
    ...(messageSnapshots ?? []).flatMap(
        ({ message }) => message?.attachments ?? [],
    ),
]

/** One entry for each file, in the menu of a message. */
export default function MenuItems({
    files,
    onOpen,
}: {
    files: Attachment[]
    onOpen(file: Attachment): void
}) {
    return (
        <Design.TableRowGroup hasIcons>
            {files.map((file, i) => (
                <Design.TableRow
                    icon={<TableRowAssetIcon name="FileIcon" />}
                    key={file.id ?? i}
                    label="Preview file"
                    onPress={() => {
                        ActionSheetActionCreators.hideActionSheet()
                        onOpen(file)
                    }}
                    subLabel={file.filename}
                />
            ))}
        </Design.TableRowGroup>
    )
}
