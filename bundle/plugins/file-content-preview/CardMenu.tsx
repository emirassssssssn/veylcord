import TableRowAssetIcon from '@veylcord/components/TableRowAssetIcon'
import { ActionSheetActionCreators } from '@veylcord/discord/actions'
import { Design } from '@veylcord/discord/design'
import { copyFile } from './copy'
import { createReader } from './reader'
import type { ComponentType } from 'react'

const SheetKey = 'FILE_CONTENT_PREVIEW_MENU'

interface CardMenuProps {
    url: string
    fileName: string
    onOpen(): void
    onChooseLanguage(): void
    onOpenInBrowser(): void
}

/** The menu of a file in a chat. */
export const openCardMenu = (props: CardMenuProps) =>
    ActionSheetActionCreators.openLazy(
        Promise.resolve({ default: CardMenu as ComponentType<any> }),
        SheetKey,
        props,
    )

function CardMenu({
    url,
    fileName,
    onOpen,
    onChooseLanguage,
    onOpenInBrowser,
}: CardMenuProps) {
    const rows: [label: string, icon: string, press: () => void][] = [
        ['Open the whole file', 'MaximizeIcon', onOpen],
        ['Copy everything', 'CopyIcon', () => void copyFile(createReader(url))],
        ['Change language', 'TextWithIcon', onChooseLanguage],
        ['Open in browser', 'LinkExternalMediumIcon', onOpenInBrowser],
    ]

    return (
        <Design.ActionSheet
            header={<Design.BottomSheetTitleHeader title={fileName} />}
        >
            <Design.Stack spacing={16} style={{ paddingVertical: 16 }}>
                <Design.TableRowGroup hasIcons>
                    {rows.map(([label, icon, press]) => (
                        <Design.TableRow
                            icon={<TableRowAssetIcon name={icon} />}
                            key={label}
                            label={label}
                            onPress={() => {
                                ActionSheetActionCreators.hideActionSheet()
                                press()
                            }}
                        />
                    ))}
                </Design.TableRowGroup>
            </Design.Stack>
        </Design.ActionSheet>
    )
}
