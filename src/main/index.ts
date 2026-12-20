// Kokoro main process bootstrap (App Flow §2).
import { app, BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { DB_FILE_NAME } from '@shared/constants'
import type { AppInfo } from '@shared/types'
import { setupLogging, log } from './logger'
import { openDatabase, type DB } from './db/connection'
import { getUserVersion } from './db/migrate'
import { SettingsRepo } from './db/repos/settingsRepo'
import { EventsRepo } from './db/repos/eventsRepo'
import { EventBus } from './core/eventBus'
import { OffsetClock } from './core/clock'
import { registerIpcHandlers } from './ipc/handlers'
import { createAvatarWindow } from './windows/avatarWindow'
import { createPanelWindow } from './windows/panelWindow'

setupLogging()

// Uncaught exceptions in main → log + keep running (TRD §10).
process.on('uncaughtException', (err) => log.error('[main] uncaught exception', err))
process.on('unhandledRejection', (reason) => log.error('[main] unhandled rejection', reason))

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  void bootstrap()
}

async function bootstrap(): Promise<void> {
  await app.whenReady()
  const isDev = !app.isPackaged

  const clock = new OffsetClock()
  const bus = new EventBus((err, event) => log.error(`[bus] listener for ${event} threw`, err))

  const dbPath = path.join(app.getPath('userData'), DB_FILE_NAME)
  let db: DB
  try {
    const opened = openDatabase(dbPath, log)
    db = opened.db
    if (opened.recoveredFrom) log.warn('[db] recovered from unreadable database file')
  } catch (err) {
    // Migration failure: Phase 7 adds the read-only "repair" mode; for now log and stop.
    log.error('[db] could not open database', err)
    app.quit()
    return
  }

  const settings = new SettingsRepo(db)
  const events = new EventsRepo(db, clock)
  events.append('app_start', { version: app.getVersion() })

  let avatar: BrowserWindow | null = null
  let panel: BrowserWindow | null = null

  const appInfo = (): AppInfo => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    dbPath,
    userVersion: getUserVersion(db),
    tables: (
      db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as {
        name: string
      }[]
    ).map((r) => r.name),
    isDev
  })

  const isTrustedSender = (e: IpcMainInvokeEvent): boolean => {
    const id = e.sender.id
    return id === avatar?.webContents.id || id === panel?.webContents.id
  }

  registerIpcHandlers({ settings, bus, appInfo, quit: () => app.quit() }, isTrustedSender)

  const openAvatar = (): void => {
    avatar = createAvatarWindow()
    avatar.webContents.on('render-process-gone', (_e, details) => {
      log.error('[avatar] renderer gone', details.reason)
      avatar?.destroy()
      openAvatar()
    })
  }
  const openPanel = (show: boolean): void => {
    const win = createPanelWindow({ showOnLoad: show })
    let recreating = false
    panel = win
    win.webContents.on('render-process-gone', (_e, details) => {
      log.error('[panel] renderer gone', details.reason)
      recreating = true
      win.destroy()
      openPanel(show)
    })
    win.on('closed', () => {
      if (panel === win) panel = null
      // Phase 0 has no tray yet, so closing the panel quits the app.
      if (!recreating) app.quit()
    })
  }

  openAvatar()
  openPanel(true) // Phase 0: show the diagnostics panel on start

  app.on('second-instance', () => panel?.show())
  app.on('window-all-closed', () => app.quit())

  let closed = false
  app.on('before-quit', () => {
    if (closed) return
    closed = true
    try {
      events.append('app_quit')
      db.close()
    } catch (err) {
      log.warn('[main] error during shutdown', err)
    }
  })

  bus.emit('app.ready')
  log.info(`[main] Kokoro ${app.getVersion()} ready (db v${getUserVersion(db)})`)
}
