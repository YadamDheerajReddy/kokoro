// Helpers shared by both windows: page loading and navigation lockdown (TRD §8).
import { app, type BrowserWindow, type WebPreferences } from 'electron'
import path from 'node:path'

export type Page = 'avatar' | 'panel'

export const secureWebPreferences = (opts: { keepAwake?: boolean } = {}): WebPreferences => ({
  preload: path.join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  spellcheck: false,
  // The avatar must keep breathing/blinking while other apps have focus.
  backgroundThrottling: !opts.keepAwake
})

/** Loads a renderer page; `hash` becomes the initial route (e.g. "settings"). */
export function loadPage(win: BrowserWindow, page: Page, hash?: string): Promise<void> {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    return win.loadURL(`${devUrl}/${page}/index.html${hash ? `#${hash}` : ''}`)
  }
  return win.loadFile(path.join(__dirname, `../renderer/${page}/index.html`), { hash })
}

/** Block navigation away from our pages and every window.open (TRD §8). */
export function lockDown(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
}
