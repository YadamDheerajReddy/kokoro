// Kokoro main process bootstrap (App Flow §2).
import { app, screen, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { DB_FILE_NAME } from '@shared/constants'
import { AVATAR_ONLY, PANEL_ONLY, type InvokeChannel } from '@shared/ipc-contract'
import type { AppInfo } from '@shared/types'
import { setupLogging, log } from './logger'
import { openDatabase, type DB } from './db/connection'
import { getUserVersion } from './db/migrate'
import { SettingsRepo } from './db/repos/settingsRepo'
import { EventsRepo } from './db/repos/eventsRepo'
import { EventBus } from './core/eventBus'
import { OffsetClock } from './core/clock'
import { registerIpcHandlers } from './ipc/handlers'
import { AvatarController, workAreas } from './windows/avatarWindow'
import { PanelController } from './windows/panelWindow'
import { buildAvatarMenu, type MenuActions } from './system/menus'
import { KokoroTray } from './system/tray'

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
  app.dock?.hide() // macOS: live in the menu bar / corner only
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

  // ---------- windows, menus, tray ----------
  let quitting = false
  const quit = (): void => {
    quitting = true
    app.quit()
  }

  const menuActions: MenuActions = {
    openPanel: (route) => panel.show(route),
    isPaused: () => settings.get('privacy.paused'),
    togglePause: () => {
      const paused = !settings.get('privacy.paused')
      settings.set('privacy.paused', paused)
      bus.emit('settings.changed', { key: 'privacy.paused', value: paused })
    },
    quit
  }

  const avatar = new AvatarController(settings, {
    onClick: () => panel.toggle(),
    onContextMenu: (win) => buildAvatarMenu(menuActions).popup({ window: win })
  })
  const panel = new PanelController({ sprite: () => avatar.spriteOnScreen(), areas: workAreas })
  const tray = new KokoroTray(menuActions, () => panel.toggle())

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

  // avatar:* only from the avatar window, panel:* only from the panel, the rest from either.
  const isAllowed = (e: IpcMainInvokeEvent, channel: InvokeChannel): boolean => {
    const id = e.sender.id
    const fromAvatar = id === avatar.webContentsId
    const fromPanel = id === panel.webContentsId
    if (AVATAR_ONLY(channel)) return fromAvatar
    if (PANEL_ONLY(channel)) return fromPanel
    return fromAvatar || fromPanel
  }

  registerIpcHandlers(
    { settings, bus, avatar, hidePanel: () => panel.hide(), appInfo, quit },
    isAllowed
  )

  const openAvatar = (): void => {
    const win = avatar.create()
    win.webContents.on('render-process-gone', (_e, details) => {
      log.error('[avatar] renderer gone', details.reason)
      win.destroy()
      if (!quitting) openAvatar() // TRD §10: recreate the window
    })
  }
  openAvatar()
  panel.preload()
  tray.create()

  // ---------- reactions ----------
  bus.on('settings.changed', ({ key }) => {
    if (key === 'avatar.scale' || key === 'ui.reducedMotion') {
      avatar.pushState()
      avatar.reclamp(false)
    }
    if (key === 'privacy.paused') tray.refresh()
  })

  // Monitor unplugged / resolution or taskbar changed → keep Kokoro on a visible screen.
  const reclamp = (): void => avatar.reclamp(false)
  screen.on('display-removed', reclamp)
  screen.on('display-added', reclamp)
  screen.on('display-metrics-changed', reclamp)

  app.on('second-instance', () => panel.show('today'))
  // Kokoro lives in the tray: closing windows never quits; only "Quit Kokoro" does.
  app.on('window-all-closed', () => {})

  let closed = false
  app.on('before-quit', () => {
    quitting = true
    if (closed) return
    closed = true
    try {
      tray.destroy()
      events.append('app_quit')
      db.close()
    } catch (err) {
      log.warn('[main] error during shutdown', err)
    }
  })

  bus.emit('app.ready')
  log.info(`[main] Kokoro ${app.getVersion()} ready (db v${getUserVersion(db)})`)
}
