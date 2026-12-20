// Helpers shared by both windows: page loading and navigation lockdown (TRD §8).
import { app, type BrowserWindow, type WebPreferences } from 'electron'
import path from 'node:path'

export type Page = 'avatar' | 'panel'

export const secureWebPreferences = (): WebPreferences => ({
  preload: path.join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  spellcheck: false
})

export function loadPage(win: BrowserWindow, page: Page): Promise<void> {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) return win.loadURL(`${devUrl}/${page}/index.html`)
  return win.loadFile(path.join(__dirname, `../renderer/${page}/index.html`))
}

/** Block navigation away from our pages and every window.open (TRD §8). */
export function lockDown(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
}
