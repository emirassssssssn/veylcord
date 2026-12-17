import HomePage from './pages/HomePage'
import { Pages } from './pages/navigation'

export default function SettingsPage() {
    return <Pages>{nav => <HomePage nav={nav} />}</Pages>
}
