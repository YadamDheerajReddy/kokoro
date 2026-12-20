// Shared domain types (Backend Schema §3, §6). Row types mirror SQLite columns in camelCase.
import type { BubbleKind } from './constants'

export type Outcome = 'answered' | 'dismissed' | 'ignored'

export type AvatarState =
  | 'idle'
  | 'blink'
  | 'stretch'
  | 'wave'
  | 'talk'
  | 'celebrate'
  | 'sleepy'
  | 'sleeping'
  | 'side-eye'
  | 'worried'
  | 'focus'
  | 'proud'

export type AvatarScale = 2 | 3 | 4

/** Payload of the main → avatar `avatar:state` event (Backend Schema §5.2). */
export interface AvatarStatePayload {
  base: AvatarState
  oneShot?: AvatarState
  scale: AvatarScale
  reducedMotion: boolean
}

export type PanelRoute = 'today' | 'log' | 'week' | 'memory' | 'settings' | 'wrapup' | 'onboarding'

export interface Project {
  id: number
  name: string
  color: string
  keywords: string[]
  archived: boolean
  createdAt: string
}

export interface Task {
  id: number
  title: string
  date: string
  isTop3: boolean
  position: number
  projectId: number | null
  doneAt: string | null
  carriedFrom: number | null
  isTomorrowFirst: boolean
  nextStep: string | null
  createdAt: string
}

export interface BubbleRequest {
  id: string
  kind: BubbleKind
  priority: number
  createdAt: Date
  notBefore?: Date
}

export interface AppInfo {
  version: string
  electron: string
  dbPath: string
  userVersion: number
  tables: string[]
  isDev: boolean
}
