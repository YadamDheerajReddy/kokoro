// Shared constants. Values come from PRD §3.1, TRD §5 and UI/UX Brief §2.

export const APP_NAME = 'Kokoro'
export const DB_FILE_NAME = 'kokoro.db'

/** The only network host Kokoro may ever talk to (TRD §1, §8). */
export const OLLAMA_URL = 'http://127.0.0.1:11434'

export const TICK_MS = 30_000

export type NudgeMode = 'chill' | 'balanced' | 'coach'

export const MODE_TABLE: Record<
  NudgeMode,
  { pulseMin: number; pulseMax: number; bodyEveryMin: number; stuckAfterHours: number }
> = {
  chill: { pulseMin: 90, pulseMax: 120, bodyEveryMin: 180, stuckAfterHours: 4 },
  balanced: { pulseMin: 60, pulseMax: 90, bodyEveryMin: 120, stuckAfterHours: 3 },
  coach: { pulseMin: 45, pulseMax: 60, bodyEveryMin: 90, stuckAfterHours: 2 }
}

/** Bubble priorities (TRD §5.3). Higher wins. */
export const BUBBLE_PRIORITY = {
  welcome_back: 100,
  focus_drift: 90,
  morning: 80,
  wrapup: 75,
  memory_followup: 60,
  stuck: 55,
  pulse: 50,
  mood: 40,
  late_night: 35,
  body: 20
} as const

export type BubbleKind = keyof typeof BUBBLE_PRIORITY

export const AVATAR_WINDOW = { width: 260, height: 220, margin: 12 } as const
export const PANEL_WINDOW = { width: 420, height: 620 } as const
