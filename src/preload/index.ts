// Preload: exposes a minimal, typed API as window.kokoro (TRD §8). No raw ipcRenderer.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type {
  EventChannel,
  EventMap,
  InvokeChannel,
  InvokeReq,
  InvokeRes
} from '../shared/ipc-contract'
import type { SettingKey, Settings } from '../shared/schemas'

// Kept as a literal list here (not imported) so the sandboxed preload bundle stays tiny.
const ALLOWED_EVENTS: readonly EventChannel[] = [
  'bubble:show',
  'bubble:hide',
  'avatar:state',
  'focus:tick',
  'state:changed',
  'nav:open'
]

function invoke<C extends InvokeChannel>(channel: C, req?: InvokeReq<C>): Promise<InvokeRes<C>> {
  return ipcRenderer.invoke(channel, req) as Promise<InvokeRes<C>>
}

const api = {
  avatar: {
    setInteractive: (interactive: boolean) => invoke('avatar:setInteractive', { interactive }),
    drag: (dx: number, dy: number) => invoke('avatar:drag', { dx, dy }),
    dragEnd: () => invoke('avatar:dragEnd'),
    click: () => invoke('avatar:click'),
    contextMenu: () => invoke('avatar:contextMenu'),
    getState: () => invoke('avatar:getState'),
    bubbleSize: (height: number) => invoke('avatar:bubbleSize', { height }),
    focusInput: () => invoke('avatar:focusInput')
  },
  bubble: {
    respond: (req: InvokeReq<'bubble:respond'>) => invoke('bubble:respond', req)
  },
  panel: {
    hide: () => invoke('panel:hide')
  },
  checkins: {
    today: () => invoke('checkins:today')
  },
  status: {
    get: () => invoke('status:get')
  },
  settings: {
    getAll: () => invoke('settings:get') as Promise<Settings>,
    get: <K extends SettingKey>(key: K) =>
      invoke('settings:get', { key }).then((r) => r[key] as Settings[K]),
    set: <K extends SettingKey>(key: K, value: Settings[K]) =>
      invoke('settings:set', { key, value })
  },
  app: {
    info: () => invoke('app:info'),
    quit: () => invoke('app:quit')
  },
  /** Dev/diagnostics only: sends an arbitrary payload so the panel can prove zod rejects it. */
  debug: {
    rawSettingsSet: (payload: unknown) =>
      ipcRenderer.invoke('settings:set', payload) as Promise<void>
  },
  on<E extends EventChannel>(channel: E, listener: (payload: EventMap[E]) => void): () => void {
    if (!ALLOWED_EVENTS.includes(channel)) throw new Error(`Event not allowed: ${channel}`)
    const wrapped = (_e: IpcRendererEvent, payload: EventMap[E]): void => listener(payload)
    ipcRenderer.on(channel, wrapped)
    return () => ipcRenderer.removeListener(channel, wrapped)
  }
}

export type KokoroApi = typeof api

contextBridge.exposeInMainWorld('kokoro', api)
