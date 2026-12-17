import SettingsPage from './SettingsPage'
import { prepare, prepareScreen, start, stop } from './runtime'

export default plugin({
    preInit: () => prepare(e => console.error('Better Themes', e)),
    init: () => prepareScreen(),
    start: () => start(),
    stop: () => stop(),
    SettingsComponent: SettingsPage,
})
