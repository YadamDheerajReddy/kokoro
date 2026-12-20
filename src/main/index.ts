// Kokoro main process bootstrap (App Flow §2).
import { app, powerMonitor, screen, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { DB_FILE_NAME } from '@shared/constants'
import { AVATAR_ONLY, PANEL_ONLY, type InvokeChannel } from '@shared/ipc-contract'
import type { AppInfo, StatusView } from '@shared/types'
import { setupLogging, log } from './logger'
import { openDatabase, type DB } from './db/connection'
import { getUserVersion } from './db/migrate'
import { SettingsRepo } from './db/repos/settingsRepo'
import { EventsRepo } from './db/repos/eventsRepo'
import { CheckinsRepo } from './db/repos/checkinsRepo'
import { TasksRepo } from './db/repos/tasksRepo'
import { ProjectsRepo } from './db/repos/projectsRepo'
import { EventBus } from './core/eventBus'
import { localDay, OffsetClock } from './core/clock'
import { canShow, type RuleState } from './core/rules'
import { Scheduler } from './core/scheduler'
import { freshBackoff } from './core/backoff'
import { TemplatePicker } from './ai/templates'
import { CheckinService } from './services/checkins'
import { BubbleController } from './services/bubbles'
import { SnoozeService } from './services/snooze'
import { registerIpcHandlers } from './ipc/handlers'
import { AvatarController, workAreas } from './windows/avatarWindow'
import { PanelController } from './windows/panelWindow'
import { buildAvatarMenu, type MenuActions } from './system/menus'
import { KokoroTray } from './system/tray'

setupLogging()

// Uncaught exceptions in main → log + keep running (TRD §10).
process.on('uncaughtException', (err) => log.error('[main] uncaught exception', err))
process.on('unhandledRejection', (reason) => log.error('[main] unhandled rejection', reason))

/** Idle seconds after which nobody is there to read a bubble (TRD §4.4 idle threshold). */
const AWAY_AFTER_SEC = 10 * 60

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
  const checkinsRepo = new CheckinsRepo(db, clock)
  events.append('app_start', { version: app.getVersion() })

  let quitting = false
  const quit = (): void => {
    quitting = true
    app.quit()
  }

  // ---------- windows ----------
  const avatar = new AvatarController(settings, {
    onClick: () => panel.toggle(),
    onContextMenu: (win) => buildAvatarMenu(menuActions).popup({ window: win })
  })
  const panel = new PanelController({ sprite: () => avatar.spriteOnScreen(), areas: workAreas })
  const notifyPanel = (topic: 'checkins' | 'status'): void => panel.send('state:changed', { topic })

  // ---------- check-ins, bubbles, scheduler (TRD §5) ----------
  const checkins = new CheckinService({
    clock,
    settings,
    checkins: checkinsRepo,
    tasks: new TasksRepo(db),
    projects: new ProjectsRepo(db),
    templates: new TemplatePicker()
  })
  const snooze = new SnoozeService(clock, settings, events)

  const bubbles = new BubbleController({
    clock,
    bus,
    events,
    settings,
    checkins,
    view: {
      send: (payload) => avatar.window?.webContents.send('bubble:show', payload),
      hide: (id) => avatar.window?.webContents.send('bubble:hide', { id }),
      setTalking: (t) => avatar.setTalking(t),
      setBackoff: (b) => avatar.setBackoff(b),
      releaseFocus: () => avatar.releaseFocus()
    },
    onChanged: () => {
      notifyPanel('checkins')
      notifyPanel('status')
    }
  })

  const ruleState = (now: Date): RuleState => ({
    paused: settings.get('privacy.paused'),
    focusActive: false, // focus blocks arrive in Phase 5
    snoozeUntil: snooze.until(now),
    lastBubbleAt: bubbles.lastBubbleAt,
    backoffActive: bubbles.backoffActive(now),
    userAway: powerMonitor.getSystemIdleTime() >= AWAY_AFTER_SEC,
    workDays: settings.get('workDays'),
    workHours: settings.get('workHours'),
    isFullscreen: () => false, // full-screen detector arrives in Phase 5
    random: Math.random
  })

  const fullscreenLogged = new Set<string>()
  const scheduler = new Scheduler(clock, (req, now) => canShow(req, ruleState(now), now), bubbles, {
    onDropped: (req, reason) => {
      log.info(`[scheduler] dropped ${req.kind} (${reason})`)
      checkins.onDropped(req)
    },
    onDeferred: (req, gate) => {
      if (gate.reason === 'fullscreen' && !fullscreenLogged.has(req.id)) {
        fullscreenLogged.add(req.id)
        events.append('fullscreen_skip', { kind: req.kind })
      }
    }
  })
  scheduler.register(checkins.pulseChecker)
  scheduler.register(checkins.moodChecker)

  const tick = (): void => {
    try {
      bus.emit('tick', { now: clock.now() })
      scheduler.tick()
      tray.refresh()
    } catch (err) {
      log.error('[scheduler] tick failed', err)
    }
  }

  // ---------- menus and tray ----------
  const menuActions: MenuActions = {
    openPanel: (route) => panel.show(route),
    isPaused: () => settings.get('privacy.paused'),
    togglePause: () => {
      const paused = !settings.get('privacy.paused')
      settings.set('privacy.paused', paused)
      bus.emit('settings.changed', { key: 'privacy.paused', value: paused })
    },
    snoozedUntil: () => snooze.until(),
    snooze: (option) => {
      snooze.snooze(option)
      bubbles.closeQuietly() // "leave me alone" also closes an open bubble
      tray.refresh(true)
      notifyPanel('status')
    },
    clearSnooze: () => {
      snooze.clear()
      tray.refresh(true)
      notifyPanel('status')
    },
    quit,
    dev: isDev
      ? {
          timeTravel: (minutes) => {
            clock.advance(minutes * 60_000)
            log.info(`[dev] time travel → offset ${clock.offset / 60_000} min`)
            tick()
            tray.refresh(true)
            notifyPanel('status')
          },
          resetClock: () => {
            clock.reset()
            tray.refresh(true)
            notifyPanel('status')
          },
          offsetMinutes: () => Math.round(clock.offset / 60_000),
          force: (kind) => {
            if (!scheduler.forceShow(kind)) log.info(`[dev] could not force ${kind} (bubble open)`)
          },
          resetBackoff: () => {
            settings.set('backoff', freshBackoff(localDay(clock.now())))
            avatar.setBackoff(false)
            notifyPanel('status')
          },
          openAvatarDevTools: () =>
            avatar.window?.webContents.openDevTools({ mode: 'detach', activate: false })
        }
      : undefined
  }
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

  const status = (): StatusView => ({
    paused: settings.get('privacy.paused'),
    snoozeUntil: snooze.until()?.toISOString() ?? null,
    backoff: bubbles.backoffActive(),
    nextPulseAt: settings.get('sched.nextPulseAt'),
    clockOffsetMin: Math.round(clock.offset / 60_000)
  })

  // avatar:* and bubble:* only from the avatar window, panel:* only from the panel.
  const isAllowed = (e: IpcMainInvokeEvent, channel: InvokeChannel): boolean => {
    const id = e.sender.id
    const fromAvatar = id === avatar.webContentsId
    const fromPanel = id === panel.webContentsId
    if (AVATAR_ONLY(channel)) return fromAvatar
    if (PANEL_ONLY(channel)) return fromPanel
    return fromAvatar || fromPanel
  }

  registerIpcHandlers(
    {
      settings,
      bus,
      avatar,
      respond: (input) => bubbles.respond(input),
      checkinsToday: () => checkinsRepo.listDay(localDay(clock.now())),
      status,
      hidePanel: () => panel.hide(),
      appInfo,
      quit
    },
    isAllowed
  )

  const openAvatar = (): void => {
    const win = avatar.create({ backoff: bubbles.backoffActive() })
    win.webContents.on('render-process-gone', (_e, details) => {
      log.error('[avatar] renderer gone', details.reason)
      bubbles.closeQuietly()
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
    if (key === 'mode') checkins.schedulePulse(clock.now()) // new pace takes effect now
    if (key === 'privacy.paused') tray.refresh(true)
    notifyPanel('status')
  })

  // Monitor unplugged / resolution or taskbar changed → keep Kokoro on a visible screen.
  const reclamp = (): void => avatar.reclamp(false)
  screen.on('display-removed', reclamp)
  screen.on('display-added', reclamp)
  screen.on('display-metrics-changed', reclamp)

  app.on('second-instance', () => panel.show('today'))
  // Kokoro lives in the tray: closing windows never quits; only "Quit Kokoro" does.
  app.on('window-all-closed', () => {})

  scheduler.start()

  let closed = false
  app.on('before-quit', () => {
    quitting = true
    if (closed) return
    closed = true
    try {
      scheduler.stop()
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
