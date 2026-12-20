// Right-click and tray menus (UI/UX Brief §4). Items whose features arrive in later phases are
// shown disabled with the phase that enables them, so the menu shape is final from v0.1.
import { Menu, type MenuItemConstructorOptions } from 'electron'
import type { PanelRoute } from '@shared/types'

export interface MenuActions {
  openPanel: (route?: PanelRoute) => void
  isPaused: () => boolean
  togglePause: () => void
  quit: () => void
}

const soon = (label: string, phase: string): MenuItemConstructorOptions => ({
  label: `${label}  (${phase})`,
  enabled: false
})

const focusSubmenu = (): MenuItemConstructorOptions => ({
  label: 'Start focus',
  submenu: [soon('25 min', 'v0.5'), soon('50 min', 'v0.5'), soon('90 min', 'v0.5')]
})

const snoozeSubmenu = (): MenuItemConstructorOptions => ({
  label: 'Leave me alone',
  submenu: [soon('1 hour', 'v0.2'), soon('2 hours', 'v0.2'), soon('Rest of today', 'v0.2')]
})

/** Right-click on Kokoro. */
export function buildAvatarMenu(a: MenuActions): Menu {
  return Menu.buildFromTemplate([
    focusSubmenu(),
    soon('Save point…', 'v0.3'),
    snoozeSubmenu(),
    soon('Done for today', 'v0.3'),
    { type: 'separator' },
    { label: 'Open panel', click: () => a.openPanel('today') },
    { label: 'Settings', click: () => a.openPanel('settings') }
  ])
}

/** Tray icon menu. */
export function buildTrayMenu(a: MenuActions): Menu {
  return Menu.buildFromTemplate([
    { label: a.isPaused() ? 'Resume watching' : 'Pause watching', click: () => a.togglePause() },
    snoozeSubmenu(),
    focusSubmenu(),
    { type: 'separator' },
    { label: 'Open panel', click: () => a.openPanel('today') },
    { label: 'Settings', click: () => a.openPanel('settings') },
    { type: 'separator' },
    { label: 'Quit Kokoro', click: () => a.quit() }
  ])
}
