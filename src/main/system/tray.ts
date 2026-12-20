// Tray icon (PRD SE-3): shows status, left-click toggles the panel, right-click opens the menu.
import { nativeImage, Tray } from 'electron'
import { buildTrayMenu, type MenuActions } from './menus'
import { trayIconPng, type TrayStatus } from './trayIcon'

export class KokoroTray {
  private tray: Tray | null = null

  constructor(
    private readonly actions: MenuActions,
    private readonly onClick: () => void
  ) {}

  create(): void {
    this.tray = new Tray(this.image(this.status()))
    this.tray.on('click', () => this.onClick())
    this.refresh()
  }

  /** Re-read pause state and update icon, tooltip and menu. */
  refresh(): void {
    if (!this.tray) return
    const status = this.status()
    this.tray.setImage(this.image(status))
    this.tray.setToolTip(status === 'paused' ? 'Kokoro — paused' : 'Kokoro — watching')
    this.tray.setContextMenu(buildTrayMenu(this.actions))
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }

  private status(): TrayStatus {
    return this.actions.isPaused() ? 'paused' : 'watching'
  }

  private image(status: TrayStatus): Electron.NativeImage {
    const img = nativeImage.createFromBuffer(trayIconPng(status, 32), { scaleFactor: 2 })
    img.addRepresentation({ scaleFactor: 1, buffer: trayIconPng(status, 16) })
    return img
  }
}
