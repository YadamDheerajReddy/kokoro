// The single source of truth for IPC channel names and payload types (Backend Schema §5).
// Request payloads are validated with zod in main (src/shared/schemas.ts + src/main/ipc).
// Channels are added to InvokeMap as each phase implements them.
import type { SettingKey, Settings } from './schemas'
import type {
  AppInfo,
  AvatarStatePayload,
  BubbleAction,
  BubbleShowPayload,
  CheckinView,
  PanelRoute,
  StatusView
} from './types'

/** Renderer → main (invoke / handle). */
export interface InvokeMap {
  // --- avatar window ---
  'avatar:setInteractive': { req: { interactive: boolean }; res: void }
  'avatar:drag': { req: { dx: number; dy: number }; res: void }
  'avatar:dragEnd': { req: undefined; res: void }
  'avatar:click': { req: undefined; res: void }
  'avatar:contextMenu': { req: undefined; res: void }
  /** Initial state on load, so the renderer never misses the first `avatar:state` push. */
  'avatar:getState': { req: undefined; res: AvatarStatePayload }
  /** Measured bubble height (0 = no bubble); main grows the window to fit. */
  'avatar:bubbleSize': { req: { height: number }; res: void }
  /** The user clicked the bubble's text box: let the window take keyboard focus. */
  'avatar:focusInput': { req: undefined; res: void }
  // --- bubble (avatar window) ---
  'bubble:respond': {
    req: { id: string; action: BubbleAction; value?: string; typed?: boolean }
    res: void
  }
  // --- panel window ---
  'panel:hide': { req: undefined; res: void }
  'checkins:today': { req: undefined; res: CheckinView[] }
  'status:get': { req: undefined; res: StatusView }
  // --- settings ---
  'settings:get': { req: { key?: SettingKey } | undefined; res: Partial<Settings> }
  'settings:set': { req: { key: SettingKey; value: unknown }; res: void }
  // --- app / diagnostics ---
  'app:info': { req: undefined; res: AppInfo }
  'app:quit': { req: undefined; res: void }
}

export type InvokeChannel = keyof InvokeMap
export type InvokeReq<C extends InvokeChannel> = InvokeMap[C]['req']
export type InvokeRes<C extends InvokeChannel> = InvokeMap[C]['res']

/** Main → renderer (send / on). Payload types are filled in by the phase that uses them. */
export interface EventMap {
  'bubble:show': BubbleShowPayload
  'bubble:hide': { id: string }
  'avatar:state': AvatarStatePayload
  'focus:tick': { remainingSec: number; drifting: boolean }
  'state:changed': { topic: 'tasks' | 'checkins' | 'focus' | 'settings' | 'memories' | 'status' }
  'nav:open': { route: PanelRoute }
}

export type EventChannel = keyof EventMap

export const INVOKE_CHANNELS = [
  'avatar:setInteractive',
  'avatar:drag',
  'avatar:dragEnd',
  'avatar:click',
  'avatar:contextMenu',
  'avatar:getState',
  'avatar:bubbleSize',
  'avatar:focusInput',
  'bubble:respond',
  'panel:hide',
  'checkins:today',
  'status:get',
  'settings:get',
  'settings:set',
  'app:info',
  'app:quit'
] as const satisfies readonly InvokeChannel[]

/** Channels only the avatar window may call. */
export const AVATAR_ONLY = (c: InvokeChannel): boolean =>
  c.startsWith('avatar:') || c.startsWith('bubble:')
/** Channels only the panel may call. */
export const PANEL_ONLY = (c: InvokeChannel): boolean => c.startsWith('panel:')

export const EVENT_CHANNELS = [
  'bubble:show',
  'bubble:hide',
  'avatar:state',
  'focus:tick',
  'state:changed',
  'nav:open'
] as const satisfies readonly EventChannel[]
