// Avatar window (TRD §4.1): transparent, frameless, always-on-top, click-through, never
// steals focus. Phase 0 shows a placeholder; sprite, drag and hit-testing arrive in Phase 1.
import { BrowserWindow, screen } from 'electron'
import { AVATAR_WINDOW } from '@shared/constants'
import { loadPage, lockDown, secureWebPreferences } from './common'

export function createAvatarWindow(): BrowserWindow {
  const { workArea } = screen.getPrimaryDisplay()
  const x = workArea.x + workArea.width - AVATAR_WINDOW.width - AVATAR_WINDOW.margin
  const y = workArea.y + workArea.height - AVATAR_WINDOW.height - AVATAR_WINDOW.margin

  const win = new BrowserWindow({
    width: AVATAR_WINDOW.width,
    height: AVATAR_WINDOW.height,
    x,
    y,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    show: false,
    alwaysOnTop: true,
    focusable: true,
    backgroundColor: '#00000000',
    webPreferences: secureWebPreferences()
  })

  win.setAlwaysOnTop(true, 'screen-saver') // stays above the taskbar
  win.setVisibleOnAllWorkspaces(true) // macOS spaces
  win.setIgnoreMouseEvents(true, { forward: true }) // click-through by default
  lockDown(win)

  win.once('ready-to-show', () => win.showInactive()) // never steal focus
  void loadPage(win, 'avatar')
  return win
}
