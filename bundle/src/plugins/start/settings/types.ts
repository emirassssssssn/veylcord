import type { RouteNames } from './constants'

declare module '@veylcord/externals/react-navigation' {
    interface ReactNavigationParamList extends VeylcordSettingsParamList {}
}

type VeylcordSettingsParamList = {
    [K in (typeof RouteNames)[keyof typeof RouteNames]]: object
}
