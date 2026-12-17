import { ToastActionCreators } from '@veylcord/discord/actions'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import { lookupModule } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import { canSchedule, openSchedule } from './schedule'
import type { ActionsProps, RightActionsProps, TextBoxRef } from './discord'
import type { TextButton } from './settings'

export interface ActionContext {
    actions: ActionsProps
    rightActions?: RightActionsProps
    textBox?: TextBoxRef
}

export interface QuickAction {
    id: string
    label: string
    /** For the settings. */
    description: string
    icon: string
    isAvailable(context: ActionContext): boolean
    press(context: ActionContext): void
}

/** `ChatInputActionType` of Discord. */
const ActionType = { Apps: 1, Thread: 2, AllPhotos: 4, Camera: 5 }

const canWrite = ({ textBox }: ActionContext) => textBox !== undefined

/** Like a key on the keyboard: at the cursor, instead of selected text. */
function insert({ textBox }: ActionContext, text: string) {
    const box = textBox?.current
    if (!box) return
    box.insertText(text, null, false)
    box.openSystemKeyboard()
}

const toast = (key: string, text: string) =>
    ToastActionCreators.open(`BETTER_CHATBOX_${key}`, { text })

/** The last text that was cleared, per channel. Only in memory. */
const cleared = new Map<string, string>()

function clear({ textBox, actions }: ActionContext) {
    const box = textBox?.current
    if (!box) return

    const channelId = actions.channel.id
    const text = box.getText()
    if (text) {
        cleared.set(channelId, text)
        box.setText('')
        toast('CLEAR', 'Cleared. Tap again to get the text back')
        return
    }

    const old = cleared.get(channelId)
    if (!old) return
    cleared.delete(channelId)
    box.setText(old)
}

async function paste(context: ActionContext) {
    const text = await Clipboard.getString()
    if (text) insert(context, text)
    else toast('PASTE', 'The clipboard has no text')
}

/** Discord asks this too, before it offers the camera. */
function hasCamera() {
    const [utils] = lookupModule(
        withProps<{ isImageCaptureIntentSupported(): boolean }>(
            'isImageCaptureIntentSupported',
        ),
    )
    return utils?.isImageCaptureIntentSupported() ?? true
}

export const QuickActions: readonly QuickAction[] = [
    {
        id: 'quick:camera',
        label: 'Camera',
        description: 'Takes a photo or video',
        icon: 'CameraIcon',
        isAvailable: ({ actions }) => actions.canUpload && hasCamera(),
        press: ({ actions }) => actions.onPressAction({}, ActionType.Camera),
    },
    {
        id: 'quick:photos',
        label: 'Photos',
        description: 'Opens your photos',
        icon: 'ImageIcon',
        isAvailable: ({ actions }) => actions.canUpload,
        press: ({ actions }) => actions.onPressAction({}, ActionType.AllPhotos),
    },
    {
        id: 'quick:files',
        label: 'Files',
        description: 'Sends a file',
        icon: 'AttachmentIcon',
        isAvailable: ({ actions }) => actions.canUpload,
        press: ({ actions }) => actions.onAttachPress(),
    },
    {
        id: 'quick:gif',
        label: 'GIFs',
        description: 'Opens the GIFs',
        icon: 'GifIcon',
        isAvailable: ({ rightActions }) => rightActions !== undefined,
        press: ({ rightActions }) =>
            rightActions?.onPressExpression({ type: 'gif' }),
    },
    {
        id: 'quick:stickers',
        label: 'Stickers',
        description: 'Opens the stickers',
        icon: 'StickerIcon',
        isAvailable: ({ rightActions }) => rightActions !== undefined,
        press: ({ rightActions }) =>
            rightActions?.onPressExpression({ type: 'sticker' }),
    },
    {
        id: 'quick:apps',
        label: 'Apps',
        description: 'Opens apps and their commands',
        icon: 'AppsIcon',
        isAvailable: ({ actions }) => actions.isAppLauncherEnabled,
        press: ({ actions }) => actions.onPressAction({}, ActionType.Apps),
    },
    {
        id: 'quick:poll',
        label: 'Poll',
        description: 'Starts a poll',
        icon: 'PollsIcon',
        isAvailable: ({ actions }) => actions.canPostPolls,
        press: ({ actions }) => actions.onPollsPress(),
    },
    {
        id: 'quick:thread',
        label: 'Thread',
        description: 'Creates a thread',
        icon: 'ThreadPlusIcon',
        isAvailable: ({ actions }) => actions.canStartThreads,
        press: ({ actions }) => actions.onPressAction({}, ActionType.Thread),
    },
    {
        id: 'quick:schedule',
        label: 'Schedule',
        description: 'Sends the message at a later time',
        icon: 'CalendarPlusIcon',
        isAvailable: ({ actions }) => canSchedule(actions.channel),
        press: ({ actions }) => openSchedule(actions.channel.id),
    },
    {
        id: 'quick:mention',
        label: 'Mention',
        description: 'Writes @ and shows the people you can mention',
        icon: 'AtIcon',
        isAvailable: canWrite,
        press: context => insert(context, '@'),
    },
    {
        id: 'quick:channel',
        label: 'Channel',
        description: 'Writes # and shows the channels of the server',
        icon: 'HashmarkIcon',
        isAvailable: canWrite,
        press: context => insert(context, '#'),
    },
    {
        id: 'quick:command',
        label: 'Command',
        description: 'Writes / if the text box is empty, and shows the commands',
        icon: 'SlashBoxIcon',
        isAvailable: canWrite,
        press(context) {
            // A command has to be the whole message
            if (context.textBox?.current?.getText())
                toast('COMMAND', 'A command needs an empty text box')
            else insert(context, '/')
        },
    },
    {
        id: 'quick:paste',
        label: 'Paste',
        description: 'Writes the text of the clipboard',
        icon: 'ClipboardListIcon',
        isAvailable: canWrite,
        press: context => void paste(context),
    },
    {
        id: 'quick:clear',
        label: 'Clear',
        description: 'Empties the text box. A second tap brings the text back',
        icon: 'BackspaceIcon',
        isAvailable: canWrite,
        press: clear,
    },
    {
        id: 'quick:keyboard',
        label: 'Hide keyboard',
        description: 'Closes the keyboard',
        icon: 'KeyboardIcon',
        isAvailable: canWrite,
        press: ({ textBox }) => textBox?.current?.dismissKeyboard(),
    },
]

export const getTextAction = (button: TextButton): QuickAction => ({
    id: button.id,
    label: button.name,
    description: button.text,
    icon: button.icon,
    isAvailable: canWrite,
    press: context => insert(context, button.text),
})
