import { ToastActionCreators } from '@veylcord/discord/actions'
import { Clipboard } from '@veylcord/externals/react-native-clipboard'
import type { Reader } from './reader'

/** Android stops apps that copy much more than this. In characters. */
const MaxLength = 200_000
const TooLong = 'This is too long to copy. Select fewer lines.'

const showToast = (text: string) =>
    ToastActionCreators.open('FILE_CONTENT_PREVIEW', { text })

/** Copies lines, and tells if it worked. */
export function copyLines(lines: string[]) {
    const length = lines.reduce((sum, line) => sum + line.length + 1, 0)
    if (length > MaxLength) {
        showToast(TooLong)
        return false
    }
    Clipboard.setString(lines.join('\n'))
    showToast('Copied')
    return true
}

/** Copies the whole file, also if the end isn't downloaded yet. */
export async function copyFile(reader: Reader) {
    // A letter never needs more than 3 bytes for each of its characters
    if ((reader.getState().size ?? 0) > MaxLength * 3) {
        showToast(TooLong)
        return
    }

    await reader.readAll()
    const { status, lines } = reader.getState()
    if (status === 'done') copyLines(lines)
    else if (status === 'full') showToast(TooLong)
    else if (status === 'failed') showToast("The file couldn't be loaded.")
    else if (status === 'not-text') showToast("This isn't a text file.")
}
