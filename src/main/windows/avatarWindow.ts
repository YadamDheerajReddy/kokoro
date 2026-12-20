// Avatar window (TRD §4.1): transparent, frameless, always-on-top, click-through, never steals
// focus. Owns hit-testing state, custom drag, position save/restore, clamping to screens, the
// bubble's room (the window grows upward while a bubble is open) and the side flip near the
// left screen edge.
import { BrowserWindow, screen, systemPreferences } from 'electron'
import { AVATAR_WINDOW } from '@shared/constants'
import { BUBBLE_MAX_W, spriteBox, windowHeightFor, type Box } from '@shared/avatarLayout'
import type { AvatarSide, AvatarState, AvatarStatePayload } from '@shared/types'
import type { SettingsRepo } from '../db/repos/settingsRepo'
import type { AvatarActions } from '../ipc/router'
import { loadPage, lockDown, secureWebPreferences } from './common'
import {
  areaForSprite,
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
  private height: number = AVATAR_WINDOW.height
  private side: AvatarSide = 'right'
  private talking = false
  private backoff = false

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

  create(initial: { backoff: boolean }): BrowserWindow {
    this.backoff = initial.backoff
    this.height = AVATAR_WINDOW.height
    this.side = 'right'
    this.talking = false
    const primary = screen.getPrimaryDisplay()
    // Saved positions are always stored for the default layout (right side, default height).
    const pos = initialWindowPosition(
      this.settings.get('avatar.position'),
      spriteBox(this.scale()),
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
      // Not focusable, so clicking or dragging Kokoro never takes the keyboard from the app you
      // are typing in. It becomes focusable only while you type into a bubble (focusInput).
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
    this.updateSide()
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
      base: this.baseState(),
      scale: this.scale(),
      reducedMotion: this.reducedMotion(),
      side: this.side,
      backoff: this.backoff
    }
  }

  /** The renderer measured its bubble: grow (or shrink back) the window, keeping the feet put. */
  setBubbleHeight(bubbleHeight: number): void {
    if (!this.win) return
    const newHeight = windowHeightFor(this.scale(), bubbleHeight)
    if (newHeight === this.height) return
    const [x = 0, y = 0] = this.win.getPosition()
    const bottom = y + this.height
    this.height = newHeight
    this.setBounds(x, bottom - newHeight)
  }

  /** The user clicked into the bubble's text box: now (and only now) take keyboard focus. */
  focusInput(): void {
    if (!this.win) return
    this.win.setFocusable(true)
    this.win.focus()
  }

  // ---------- called by main services ----------

  releaseFocus(): void {
    if (!this.win || !this.win.isFocusable()) return
    this.win.blur()
    this.win.setFocusable(false)
  }

  setTalking(talking: boolean): void {
    if (this.talking === talking) return
    this.talking = talking
    this.pushState()
  }

  setBackoff(active: boolean): void {
    if (this.backoff === active) return
    this.backoff = active
    this.pushState()
  }

  sprite(): Box {
    return spriteBox(this.scale(), { height: this.height, side: this.side })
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
    this.updateSide()
    if (save) this.savePosition()
  }

  pushState(): void {
    this.win?.webContents.send('avatar:state', this.getState())
  }

  // ---------- helpers ----------

  private scale(): 2 | 3 | 4 {
    return this.settings.get('avatar.scale')
  }

  private baseState(): AvatarState {
    return this.talking ? 'talk' : 'idle'
  }

  /**
   * The bubble opens on the side away from the nearest screen edge. Near the left edge the
   * character moves to the left of its window so the bubble opens to the right. The sprite
   * itself never moves on screen.
   */
  private updateSide(): void {
    const abs = this.spriteOnScreen()
    if (!abs) return
    const area = areaForSprite(abs, workAreas())
    const needed = BUBBLE_MAX_W - abs.width + 8
    const roomLeft = abs.x - area.x
    const roomRight = area.x + area.width - (abs.x + abs.width)
    const desired: AvatarSide = roomLeft < needed && roomRight > roomLeft ? 'left' : 'right'
    if (desired === this.side) return
    this.side = desired
    const sprite = this.sprite()
    this.setBounds(abs.x - sprite.x, abs.y - sprite.y)
    this.pushState()
  }

  /** Save as the default-layout window position so a restart restores the same sprite spot. */
  private savePosition(): void {
    const abs = this.spriteOnScreen()
    if (!abs) return
    const ref = spriteBox(this.scale())
    const pos = clampWindowPosition({ x: abs.x - ref.x, y: abs.y - ref.y }, ref, workAreas())
    this.settings.set('avatar.position', pos)
  }

  private setBounds(x: number, y: number): void {
    // setBounds (not setPosition) so the size never drifts when crossing monitors with
    // different scale factors.
    this.win?.setBounds({ x, y, width: AVATAR_WINDOW.width, height: this.height })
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
