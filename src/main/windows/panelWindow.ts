// Panel window (TRD §4.2, UI/UX Brief §5): frameless 420×620, anchored above the avatar,
// hidden on blur, toggled by clicking the character or the tray. Destroyed after 10 minutes
// hidden to save RAM (TRD §9) and recreated on demand.
import { BrowserWindow } from 'electron'
import { PANEL_WINDOW } from '@shared/constants'
import type { Box } from '@shared/avatarLayout'
import type { PanelRoute } from '@shared/types'
import type { EventChannel, EventMap } from '@shared/ipc-contract'
import { loadPage, lockDown, secureWebPreferences } from './common'
import { panelPosition, type WorkArea } from './position'
import { log } from '../logger'

const DESTROY_AFTER_HIDDEN_MS = 10 * 60_000
/** A click on the avatar right after a blur-hide must not reopen the panel. */
const REOPEN_GUARD_MS = 250

export interface PanelAnchor {
  sprite: () => Box | null
  areas: () => WorkArea[]
}

export class PanelController {
  private win: BrowserWindow | null = null
  private destroyTimer: NodeJS.Timeout | null = null
  private lastBlurHideAt = 0

  constructor(private readonly anchor: PanelAnchor) {}

  get webContentsId(): number | undefined {
    return this.win?.webContents.id
  }

  /** Push an event to the panel if it exists (it may be destroyed while hidden). */
  send<E extends EventChannel>(channel: E, payload: EventMap[E]): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, payload)
  }

  isVisible(): boolean {
    return !!this.win && !this.win.isDestroyed() && this.win.isVisible()
  }

  /** Create the window hidden so the first open is instant. */
  preload(): void {
    this.ensure('today')
  }

  toggle(): void {
    if (this.isVisible()) {
      this.hide()
      return
    }
    if (Date.now() - this.lastBlurHideAt < REOPEN_GUARD_MS) return
    this.show()
  }

  show(route?: PanelRoute): void {
    const fresh = !this.win
    const win = this.ensure(route ?? 'today')
    if (route && !fresh) win.webContents.send('nav:open', { route })
    this.clearDestroyTimer()
    this.position(win)
    const reveal = (): void => {
      win.show()
      win.focus()
    }
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', reveal)
    else reveal()
  }

  hide(): void {
    if (!this.win || this.win.isDestroyed()) return
    this.win.hide()
    this.startDestroyTimer()
  }

  private ensure(route: PanelRoute): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win

    const win = new BrowserWindow({
      width: PANEL_WINDOW.width,
      height: PANEL_WINDOW.height,
      frame: false,
      transparent: true, // lets the panel have 16 px rounded corners
      backgroundColor: '#00000000',
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      webPreferences: secureWebPreferences()
    })
    win.setAlwaysOnTop(true, 'pop-up-menu')
    lockDown(win)

    win.on('blur', () => {
      if (win.webContents.isDevToolsOpened()) return // keep it open while debugging
      this.lastBlurHideAt = Date.now()
      this.hide()
    })
    win.webContents.on('render-process-gone', (_e, details) => {
      log.error('[panel] renderer gone', details.reason)
      win.destroy()
    })
    win.on('closed', () => {
      if (this.win === win) this.win = null
      this.clearDestroyTimer()
    })

    void loadPage(win, 'panel', route)
    this.win = win
    return win
  }

  private position(win: BrowserWindow): void {
    const sprite = this.anchor.sprite()
    if (!sprite) return
    const pos = panelPosition(sprite, PANEL_WINDOW, this.anchor.areas())
    win.setBounds({ ...pos, width: PANEL_WINDOW.width, height: PANEL_WINDOW.height })
  }

  private startDestroyTimer(): void {
    this.clearDestroyTimer()
    this.destroyTimer = setTimeout(() => {
      if (this.win && !this.win.isVisible()) this.win.destroy()
    }, DESTROY_AFTER_HIDDEN_MS)
  }

  private clearDestroyTimer(): void {
    if (this.destroyTimer) clearTimeout(this.destroyTimer)
    this.destroyTimer = null
  }
}
