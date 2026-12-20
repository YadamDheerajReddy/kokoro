// Tray icon (PRD SE-3, UI/UX Brief §4): lavender dot = watching, grey dot = paused or snoozed.
// Left-click toggles the panel, right-click opens the menu.
import { nativeImage, Tray } from 'electron'
import { buildTrayMenu, type MenuActions } from './menus'
import { trayIconPng, type TrayStatus } from './trayIcon'

const hhmm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

export class KokoroTray {
  private tray: Tray | null = null
  private lastKey = ''

  constructor(
    private readonly actions: MenuActions,
    private readonly onClick: () => void
  ) {}

  create(): void {
    this.tray = new Tray(this.image('watching'))
    this.tray.on('click', () => this.onClick())
    this.refresh(true)
  }

  /** Update icon, tooltip and menu. Cheap to call every tick: only rebuilds on change. */
  refresh(force = false): void {
    if (!this.tray) return
    const paused = this.actions.isPaused()
    const until = this.actions.snoozedUntil()
    const offset = this.actions.dev?.offsetMinutes() ?? 0
    const key = `${paused}|${until?.getTime() ?? ''}|${offset}`
    if (!force && key === this.lastKey) return
    this.lastKey = key

    const status: TrayStatus = paused || until ? 'paused' : 'watching'
    this.tray.setImage(this.image(status))
    this.tray.setToolTip(
      paused
        ? 'Kokoro — paused'
        : until
          ? `Kokoro — leaving you alone until ${hhmm(until)}`
          : 'Kokoro — watching'
    )
    this.tray.setContextMenu(buildTrayMenu(this.actions))
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }

  private image(status: TrayStatus): Electron.NativeImage {
    const img = nativeImage.createFromBuffer(trayIconPng(status, 32), { scaleFactor: 2 })
    img.addRepresentation({ scaleFactor: 1, buffer: trayIconPng(status, 16) })
    return img
  }
}
