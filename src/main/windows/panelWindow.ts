// Panel window (TRD §4.2): frameless 420×620, anchored above the avatar.
// Phase 0 shows it on start as a diagnostics page; hide-on-blur and toggling arrive in Phase 1.
import { BrowserWindow, screen } from 'electron'
import { AVATAR_WINDOW, PANEL_WINDOW } from '@shared/constants'
import { loadPage, lockDown, secureWebPreferences } from './common'

export function createPanelWindow(opts: { showOnLoad: boolean }): BrowserWindow {
  const { workArea } = screen.getPrimaryDisplay()
  const x = workArea.x + workArea.width - PANEL_WINDOW.width - AVATAR_WINDOW.margin
  const y = Math.max(
    workArea.y,
    workArea.y + workArea.height - AVATAR_WINDOW.height - PANEL_WINDOW.height - AVATAR_WINDOW.margin
  )

  const win = new BrowserWindow({
    width: PANEL_WINDOW.width,
    height: PANEL_WINDOW.height,
    x,
    y,
    frame: false,
    resizable: false,
    show: false,
    skipTaskbar: true,
    backgroundColor: '#FAFAFD',
    webPreferences: secureWebPreferences()
  })
  lockDown(win)

  if (opts.showOnLoad) win.once('ready-to-show', () => win.show())
  void loadPage(win, 'panel')
  return win
}
