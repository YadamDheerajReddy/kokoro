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

/** Which side of the avatar window the character sits on (the bubble opens toward the other). */
export type AvatarSide = 'left' | 'right'

/** Payload of the main → avatar `avatar:state` event (Backend Schema §5.2). */
export interface AvatarStatePayload {
  base: AvatarState
  oneShot?: AvatarState
  scale: AvatarScale
  reducedMotion: boolean
  side: AvatarSide
  /** Back-off active: the character sits lower and smaller (90%). */
  backoff: boolean
}

export type CheckinType =
  | 'pulse'
  | 'mood'
  | 'body'
  | 'late_night'
  | 'morning'
  | 'welcome_back'
  | 'stuck'
  | 'memory_followup'
  | 'wrapup_tomorrow'

export interface QuickReply {
  label: string
  value: string
  /** Screen-reader label, e.g. "Exhausted" for 😫. */
  ariaLabel?: string
}

/** Value of the "Something else…" quick reply: the renderer reveals the text box. */
export const OTHER_REPLY = '__other__'

export interface BubbleShowPayload {
  id: string
  kind: string
  text: string
  quickReplies: QuickReply[]
  /** Show the text box straight away (otherwise only after "Something else…"). */
  allowText: boolean
  autoHideSec: number
  /** Emoji-only replies render as a row of round buttons. */
  emojiReplies?: boolean
}

export type BubbleAction = 'reply' | 'dismiss' | 'timeout'

export interface CheckinView {
  id: number
  type: CheckinType
  prompt: string
  answer: string | null
  outcome: Outcome
  mood: number | null
  taskId: number | null
  projectId: number | null
  createdAt: string
}

export interface StatusView {
  paused: boolean
  snoozeUntil: string | null
  backoff: boolean
  nextPulseAt: string | null
  clockOffsetMin: number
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
