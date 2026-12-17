import { getModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'
import { lookupModule } from '@veylcord/modules/finders'
import { withProps } from '@veylcord/modules/finders/filters'
import { instead } from '@veylcord/patcher'

/** Where Discord has the parts that the plugin changes. */
const Paths = {
    menu: 'modules/messages/native/long_press/LongPressMessageActionSheetUtils.tsx',
    alerts: 'actions/native/AlertActionCreators.tsx',
}

/** Discord's name for the title of the question, in all languages. */
const DeleteTitle = 'MWMcg7'

interface MenuModule {
    /** Does what the user chose in the menu of a message. */
    longPressMessageOptionHandler(options: object): unknown
}

interface Alert {
    title?: unknown
    onConfirm?: () => unknown
}

interface AlertsModule {
    default: { show(alert: Alert): unknown }
}

/** Discord's texts in the language of the user. */
interface Texts {
    intl: { string(text: unknown): string }
    t: Record<string, unknown>
}

function getDeleteTitle() {
    const [texts] = lookupModule(
        withProps<Texts & { international: unknown }>(
            'intl',
            't',
            'international',
        ),
    )
    const text = texts?.t[DeleteTitle]
    return text ? texts!.intl.string(text) : undefined
}

export default plugin({
    start({ cleanup, logger }) {
        /** The menu also asks before it pins a message, for example. */
        let isFromMenu = false

        /** If it isn't sure, Discord asks as always. */
        function isDeleting({ title, onConfirm }: Alert) {
            if (!isFromMenu || !title || typeof onConfirm !== 'function')
                return false
            try {
                return title === getDeleteTitle()
            } catch (error) {
                logger.error('Could not read the title of a question', error)
                return false
            }
        }

        cleanup(
            getModuleWithImportedPath<MenuModule>(Paths.menu, exports => {
                cleanup(
                    instead(
                        exports,
                        'longPressMessageOptionHandler',
                        (args, original) => {
                            isFromMenu = true
                            try {
                                return original(...args)
                            } finally {
                                isFromMenu = false
                            }
                        },
                    ),
                )
            }),
            getModuleWithImportedPath<AlertsModule>(
                Paths.alerts,
                ({ default: alerts }) => {
                    cleanup(
                        instead(alerts, 'show', (args, original) =>
                            isDeleting(args[0])
                                ? void args[0].onConfirm!()
                                : original(...args),
                        ),
                    )
                },
            ),
        )
    },
})
