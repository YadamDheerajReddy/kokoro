// Avatar window (TRD §4.1): transparent, frameless, always-on-top, click-through, never steals
// focus. Owns hit-testing state, custom drag, position save/restore and clamping to screens.
import { BrowserWindow, screen, systemPreferences } from 'electron'
import { AVATAR_WINDOW } from '@shared/constants'
import { spriteBox, type Box } from '@shared/avatarLayout'
import type { AvatarState, AvatarStatePayload } from '@shared/types'
import type { SettingsRepo } from '../db/repos/settingsRepo'
import type { AvatarActions } from '../ipc/router'
import { loadPage, lockDown, secureWebPreferences } from './common'
import {
  clampWindowPosition,
  initialWindowPosition,
  spriteOnScreen,
  type WorkArea
} from './position'
import { log } from '../logger'

export interface AvatarCallbacks {
  onClick: () => void
  onContextMenu: (win: BrowserWindow) => void
}

export function workAreas(): WorkArea[] {
  return screen.getAllDisplays().map((d) => ({ id: d.id, ...d.workArea }))
}

export class AvatarController implements AvatarActions {
  private win: BrowserWindow | null = null
  private dragging = false
  private base: AvatarState = 'idle'

  constructor(
    private readonly settings: SettingsRepo,
    private readonly callbacks: AvatarCallbacks
  ) {}

  get window(): BrowserWindow | null {
    return this.win
  }

  get webContentsId(): number | undefined {
    return this.win?.webContents.id
  }

  create(): BrowserWindow {
    const sprite = this.sprite()
    const primary = screen.getPrimaryDisplay()
    const saved = this.settings.get('avatar.position')
    const pos = initialWindowPosition(
      saved,
      sprite,
      workAreas(),
      { id: primary.id, ...primary.workArea },
      AVATAR_WINDOW.margin
    )

    const win = new BrowserWindow({
      width: AVATAR_WINDOW.width,
      height: AVATAR_WINDOW.height,
      x: pos.x,
      y: pos.y,
      transparent: true,
      frame: false,
      resizable: false,
      movable: false, // we move it ourselves (custom drag)
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: false,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      // Not focusable, so clicking or dragging Kokoro never takes the keyboard away from the
      // app you are typing in. Phase 2 makes it focusable only while a bubble text box is used.
      focusable: false,
      backgroundColor: '#00000000',
      webPreferences: secureWebPreferences({ keepAwake: true })
    })

    win.setAlwaysOnTop(true, 'screen-saver') // stays above the taskbar
    win.setVisibleOnAllWorkspaces(true) // macOS spaces
    win.setIgnoreMouseEvents(true, { forward: true }) // click-through by default
    lockDown(win)

    win.once('ready-to-show', () => win.showInactive()) // never steal focus
    win.on('closed', () => {
      if (this.win === win) this.win = null
    })
    void loadPage(win, 'avatar')
    this.win = win
    return win
  }

  // ---------- AvatarActions (called over IPC) ----------

  setInteractive(interactive: boolean): void {
    if (!this.win) return
    if (!interactive && this.dragging) return // keep catching the mouse mid-drag
    this.win.setIgnoreMouseEvents(!interactive, { forward: true })
  }

  dragBy(dx: number, dy: number): void {
    if (!this.win) return
    this.dragging = true
    const [x = 0, y = 0] = this.win.getPosition()
    this.setBounds(Math.round(x + dx), Math.round(y + dy))
  }

  dragEnd(): void {
    this.dragging = false
    this.reclamp(true)
  }

  click(): void {
    this.callbacks.onClick()
  }

  contextMenu(): void {
    if (this.win) this.callbacks.onContextMenu(this.win)
  }

  getState(): AvatarStatePayload {
    return {
      base: this.base,
      scale: this.settings.get('avatar.scale'),
      reducedMotion: this.reducedMotion()
    }
  }

  // ---------- helpers ----------

  sprite(): Box {
    return spriteBox(this.settings.get('avatar.scale'))
  }

  /** The sprite's rectangle in screen coordinates (used to anchor the panel). */
  spriteOnScreen(): Box | null {
    if (!this.win) return null
    const [x = 0, y = 0] = this.win.getPosition()
    return spriteOnScreen({ x, y }, this.sprite())
  }

  /** Keep the sprite fully on a visible display (after drag or a monitor change). */
  reclamp(save: boolean): void {
    if (!this.win) return
    const [x = 0, y = 0] = this.win.getPosition()
    const pos = clampWindowPosition({ x, y }, this.sprite(), workAreas())
    this.setBounds(pos.x, pos.y)
    if (save) this.settings.set('avatar.position', pos)
  }

  pushState(): void {
    this.win?.webContents.send('avatar:state', this.getState())
  }

  private setBounds(x: number, y: number): void {
    // setBounds (not setPosition) so the size never drifts when crossing monitors with
    // different scale factors.
    this.win?.setBounds({ x, y, width: AVATAR_WINDOW.width, height: AVATAR_WINDOW.height })
  }

  private reducedMotion(): boolean {
    const pref = this.settings.get('ui.reducedMotion')
    if (pref !== 'system') return pref === 'on'
    try {
      return systemPreferences.getAnimationSettings().prefersReducedMotion
    } catch (err) {
      log.warn('[avatar] could not read OS animation settings', err)
      return false
    }
  }
}
