// Right-click and tray menus (UI/UX Brief §4). Items whose features arrive in later phases are
// shown disabled with the version that enables them, so the menu shape is final from v0.1.
import { Menu, type MenuItemConstructorOptions } from 'electron'
import type { PanelRoute } from '@shared/types'
import type { SnoozeOption } from '../services/snooze'

export interface DevActions {
  timeTravel: (minutes: number) => void
  resetClock: () => void
  offsetMinutes: () => number
  force: (kind: 'pulse' | 'mood') => void
  resetBackoff: () => void
  openAvatarDevTools: () => void
}

export interface MenuActions {
  openPanel: (route?: PanelRoute) => void
  isPaused: () => boolean
  togglePause: () => void
  snoozedUntil: () => Date | null
  snooze: (option: SnoozeOption) => void
  clearSnooze: () => void
  quit: () => void
  /** Present only in dev builds. */
  dev?: DevActions
}

const soon = (label: string, version: string): MenuItemConstructorOptions => ({
  label: `${label}  (${version})`,
  enabled: false
})

const hhmm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

const focusSubmenu = (): MenuItemConstructorOptions => ({
  label: 'Start focus',
  submenu: [soon('25 min', 'v0.5'), soon('50 min', 'v0.5'), soon('90 min', 'v0.5')]
})

function snoozeSubmenu(a: MenuActions): MenuItemConstructorOptions {
  const until = a.snoozedUntil()
  const items: MenuItemConstructorOptions[] = [
    { label: '1 hour', click: () => a.snooze('1h') },
    { label: '2 hours', click: () => a.snooze('2h') },
    { label: 'Rest of today', click: () => a.snooze('today') }
  ]
  if (until) {
    items.push(
      { type: 'separator' },
      { label: `Snoozed until ${hhmm(until)}`, enabled: false },
      { label: "I'm back — stop snoozing", click: () => a.clearSnooze() }
    )
  }
  return { label: 'Leave me alone', submenu: items }
}

function devSubmenu(dev: DevActions): MenuItemConstructorOptions {
  const offset = dev.offsetMinutes()
  return {
    label: 'Developer',
    submenu: [
      { label: 'Time travel +30 min', click: () => dev.timeTravel(30) },
      { label: 'Time travel +2 hours', click: () => dev.timeTravel(120) },
      {
        label: offset ? `Reset time travel (now +${offset} min)` : 'Reset time travel',
        enabled: offset !== 0,
        click: () => dev.resetClock()
      },
      { type: 'separator' },
      { label: 'Force pulse now', click: () => dev.force('pulse') },
      { label: 'Force mood now', click: () => dev.force('mood') },
      { label: 'Reset back-off', click: () => dev.resetBackoff() },
      { type: 'separator' },
      { label: 'Open avatar DevTools', click: () => dev.openAvatarDevTools() }
    ]
  }
}

/** Right-click on Kokoro. */
export function buildAvatarMenu(a: MenuActions): Menu {
  return Menu.buildFromTemplate([
    focusSubmenu(),
    soon('Save point…', 'v0.3'),
    snoozeSubmenu(a),
    soon('Done for today', 'v0.3'),
    { type: 'separator' },
    { label: 'Open panel', click: () => a.openPanel('today') },
    { label: 'Settings', click: () => a.openPanel('settings') }
  ])
}

/** Tray icon menu. */
export function buildTrayMenu(a: MenuActions): Menu {
  const template: MenuItemConstructorOptions[] = [
    { label: a.isPaused() ? 'Resume watching' : 'Pause watching', click: () => a.togglePause() },
    snoozeSubmenu(a),
    focusSubmenu(),
    { type: 'separator' },
    { label: 'Open panel', click: () => a.openPanel('today') },
    { label: 'Settings', click: () => a.openPanel('settings') }
  ]
  if (a.dev) template.push({ type: 'separator' }, devSubmenu(a.dev))
  template.push({ type: 'separator' }, { label: 'Quit Kokoro', click: () => a.quit() })
  return Menu.buildFromTemplate(template)
}
