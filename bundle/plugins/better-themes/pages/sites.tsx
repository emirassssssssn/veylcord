import { Design } from '@veylcord/discord/design'
import type { Editor } from './model'

/** Lets the user decide which sites a theme can load pictures from. */
export const SitesGroup = ({ editor }: { editor: Editor }) =>
    editor.theme.hosts.length ? (
        <Design.TableRowGroup
            description="Such a site sees the internet address of your phone, like with each picture that you open in a browser. Without your OK, the theme shows up without its pictures."
            title="Pictures from the internet"
        >
            {editor.theme.hosts.map(host => (
                <Design.TableSwitchRow
                    key={host}
                    label={host}
                    onValueChange={isAllowed => editor.allow(host, isAllowed)}
                    subLabel="Load pictures from this site"
                    value={editor.hosts.includes(host)}
                />
            ))}
        </Design.TableRowGroup>
    ) : null
