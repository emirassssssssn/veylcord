import { Tokens } from '@veylcord/discord/common/tokens'
import { Design } from '@veylcord/discord/design'
import { lookupModuleWithImportedPath } from '@veylcord/discord/utils/modules/finders'

/** The same in all themes of Discord. */
export const ScrollbarColor = '#595a63'

/** Discord's own fonts. */
export const Fonts = {
    code: 'ggmono-Normal',
    name: 'ggsans-Medium',
    size: 'ggsans-Normal',
}

/** Follows the theme of Discord. */
function createSheet() {
    const { colors } = Tokens.default

    return Design.createStyles({
        page: { flex: 1, backgroundColor: colors.BACKGROUND_BASE_LOW },
        center: {
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: 24,
        },
        centerText: { textAlign: 'center' },
        topBar: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderColor: colors.BORDER_SUBTLE,
        },
        // The part with the text, as in the chats of computers
        area: {
            flex: 1,
            overflow: 'hidden',
            backgroundColor: colors.BACKGROUND_BASE_LOWEST,
        },
        scrollbarArea: {
            position: 'absolute',
            top: 0,
            right: 2,
            bottom: 0,
        },
        scrollbar: {
            flex: 1,
            width: 6,
            alignSelf: 'flex-end',
            borderRadius: 3,
            backgroundColor: ScrollbarColor,
        },
        bottomBar: {
            borderTopWidth: 1,
            borderColor: colors.BORDER_SUBTLE,
            backgroundColor: colors.BACKGROUND_SURFACE_HIGH,
        },
        bottomRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            minHeight: 60,
            paddingLeft: 16,
            paddingRight: 8,
        },
        noticeRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderColor: colors.BORDER_SUBTLE,
        },
        languageRow: {
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 48,
            paddingHorizontal: 16,
        },
        grow: { flex: 1 },
        icon: { width: 24, height: 24, tintColor: colors.ICON_DEFAULT },
        code: { fontFamily: `${Fonts.code}, SourceCodePro-Normal` },
        text: { color: colors.TEXT_CODE },
        number: { color: colors.TEXT_MUTED },
        selected: { backgroundColor: colors.BACKGROUND_MOD_STRONG },
        mark: { backgroundColor: colors.MENTION_BACKGROUND },
        currentMark: {
            color: colors.STATUS_WARNING_TEXT,
            backgroundColor: colors.STATUS_WARNING_BACKGROUND,
        },
    })
}

let useSheet: ReturnType<typeof createSheet> | undefined

export function useStyles() {
    useSheet ??= createSheet()
    return useSheet()
}

type UseInsets = () => { bottom: number }

let useInsets: UseInsets | undefined

/** The size of the buttons or the line at the bottom of the phone. */
export function useBottomSpace() {
    // Discord's own windows use the same. Once chosen, it can't change, as
    // React needs the same hooks each time.
    useInsets ??=
        lookupModuleWithImportedPath<{ default: UseInsets }>(
            'modules/safe_area/useSafeAreaInsets.native.tsx',
        )[0]?.default ?? (() => ({ bottom: 0 }))
    return useInsets().bottom
}
