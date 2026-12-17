import { ToastActionCreators } from '@veylcord/discord/actions'
import { lookupModule } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'

interface MessageActionCreators {
    fetchMessages(options: object): Promise<unknown>
    jumpToMessage(options: {
        channelId: string
        messageId: string
        flash: boolean
    }): Promise<unknown>
}

interface HTTPUtils {
    HTTP: {
        get(request: {
            url: string
            query: Record<string, string | number>
            timeout: number
            rejectWithError: boolean
        }): Promise<{ body: { id: string }[] }>
    }
    getAPIBaseURL(): string
}

const Key = 'JUMP_TO_TOP'
const Timeout = 10_000

/** Asks Discord for the oldest message. It can only jump to a real one. */
async function findFirstMessage(channelId: string) {
    const [utils] = lookupModule(withProps<HTTPUtils>('HTTP', 'getAPIBaseURL'))
    const { body } = await utils!.HTTP.get({
        url: `/channels/${channelId}/messages`,
        query: { after: '0', limit: 1 },
        timeout: Timeout,
        rejectWithError: false,
    })
    return body[0]?.id
}

/** Does nothing more if the user leaves the channel in the meantime. */
export async function jumpToTop(channelId: string, isOpen: () => boolean) {
    try {
        const messageId = await findFirstMessage(channelId)
        if (!isOpen()) return

        if (!messageId) {
            ToastActionCreators.open(Key, { text: 'No messages to jump to' })
            return
        }

        const [actions] = lookupModule(
            withProps<MessageActionCreators>('jumpToMessage', 'fetchMessages'),
        )
        await actions!.jumpToMessage({ channelId, messageId, flash: true })
    } catch {
        if (isOpen())
            ToastActionCreators.open(Key, {
                text: 'Could not load the first message',
                variant: 'critical',
            })
    }
}
