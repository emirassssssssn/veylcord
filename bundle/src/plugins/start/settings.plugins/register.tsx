import {
    addSettingsItemToSection,
    registerSettingsItems,
} from '@veylcord/discord/modules/settings'
import { Setting } from './constants'
import VeylcordPluginsAdvancedSetting from './definitions/VeylcordPluginsAdvancedSetting'
import VeylcordPluginsBrowseSetting from './definitions/VeylcordPluginsBrowseSetting'
import VeylcordPluginsSetting from './definitions/VeylcordPluginsSetting'
import VeylcordPluginsUpdatesSetting from './definitions/VeylcordPluginsUpdatesSetting'

registerSettingsItems({
    [Setting.VeylcordPlugins]: VeylcordPluginsSetting,
    [Setting.VeylcordPluginsAdvanced]: VeylcordPluginsAdvancedSetting,
    [Setting.VeylcordPluginsBrowse]: VeylcordPluginsBrowseSetting,
    [Setting.VeylcordPluginsUpdates]: VeylcordPluginsUpdatesSetting,
})

// The settings plugin registers this section, and it always starts before us (we depend on it).
addSettingsItemToSection('VEYLCORD', Setting.VeylcordPlugins, 1)
