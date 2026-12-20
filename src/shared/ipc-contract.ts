// The single source of truth for IPC channel names and payload types (Backend Schema §5).
// Request payloads are validated with zod in main (src/shared/schemas.ts + src/main/ipc).
// Channels are added to InvokeMap as each phase implements them.
import type { SettingKey, Settings } from './schemas'
import type { AppInfo } from './types'

/** Renderer → main (invoke / handle). */
export interface InvokeMap {
  'settings:get': { req: { key?: SettingKey } | undefined; res: Partial<Settings> }
  'settings:set': { req: { key: SettingKey; value: unknown }; res: void }
  /** Diagnostics for the panel (Phase 0). */
  'app:info': { req: undefined; res: AppInfo }
  'app:quit': { req: undefined; res: void }
}

export type InvokeChannel = keyof InvokeMap
export type InvokeReq<C extends InvokeChannel> = InvokeMap[C]['req']
export type InvokeRes<C extends InvokeChannel> = InvokeMap[C]['res']

/** Main → renderer (send / on). Payload types are filled in by the phase that uses them. */
export interface EventMap {
  'bubble:show': {
    id: string
    kind: string
    text: string
    quickReplies: { label: string; value: string }[]
    allowText: boolean
    autoHideSec: number
  }
  'bubble:hide': { id: string }
  'avatar:state': { base: string; oneShot?: string; scale: number; reducedMotion: boolean }
  'focus:tick': { remainingSec: number; drifting: boolean }
  'state:changed': { topic: 'tasks' | 'checkins' | 'focus' | 'settings' | 'memories' }
  'nav:open': { route: 'today' | 'wrapup' | 'week' | 'memory' | 'settings' | 'onboarding' }
}

export type EventChannel = keyof EventMap

export const INVOKE_CHANNELS = [
  'settings:get',
  'settings:set',
  'app:info',
  'app:quit'
] as const satisfies readonly InvokeChannel[]

export const EVENT_CHANNELS = [
  'bubble:show',
  'bubble:hide',
  'avatar:state',
  'focus:tick',
  'state:changed',
  'nav:open'
] as const satisfies readonly EventChannel[]
