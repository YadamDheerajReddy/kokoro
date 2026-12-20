// Back-off over the last 10 bubble outcomes (TRD §5.3, App Flow §3). Pure.
//  - 3 dismissals in a row → back-off ON until midnight. An ignored bubble (45 s timeout)
//    counts as half a dismissal, so e.g. dismiss + dismiss + ignore + ignore also triggers it.
//  - While ON, once at least 3 more outcomes have come in and the response rate over the last
//    10 is ≥ 60%, back-off turns OFF. (Waiting for 3 new outcomes stops it from switching off
//    the moment it switches on, when older answers still fill the window.)
//  - A new local day starts fresh.
import type { Outcome } from '@shared/types'

export const BACKOFF_WINDOW = 10
const TRIGGER_WEIGHT = 3
const CLEAR_RATE = 0.6
const CLEAR_MIN_NEW = 3

export interface BackoffState {
  day: string
  active: boolean
  recent: Outcome[]
  sinceOn: number
}

export function freshBackoff(day: string): BackoffState {
  return { day, active: false, recent: [], sinceOn: 0 }
}

/** Saved state for today, or a fresh one if it is from another day (or missing). */
export function backoffForDay(saved: BackoffState | null | undefined, day: string): BackoffState {
  if (!saved || saved.day !== day) return freshBackoff(day)
  return { ...saved, recent: [...saved.recent], sinceOn: saved.sinceOn ?? 0 }
}

/** Dismissal weight of the trailing run (stops at the most recent answer). */
export function trailingDismissWeight(recent: readonly Outcome[]): number {
  let w = 0
  for (let i = recent.length - 1; i >= 0; i--) {
    const o = recent[i]
    if (o === 'answered') break
    w += o === 'dismissed' ? 1 : 0.5
  }
  return w
}

export function responseRate(recent: readonly Outcome[]): number {
  if (recent.length === 0) return 1
  return recent.filter((o) => o === 'answered').length / recent.length
}

export type BackoffChange = 'on' | 'off' | null

export function recordOutcome(
  saved: BackoffState | null | undefined,
  outcome: Outcome,
  day: string
): { state: BackoffState; change: BackoffChange } {
  const s = backoffForDay(saved, day)
  s.recent = [...s.recent, outcome].slice(-BACKOFF_WINDOW)

  if (!s.active) {
    if (trailingDismissWeight(s.recent) >= TRIGGER_WEIGHT) {
      return { state: { ...s, active: true, sinceOn: 0 }, change: 'on' }
    }
    return { state: s, change: null }
  }

  s.sinceOn += 1
  if (s.sinceOn >= CLEAR_MIN_NEW && responseRate(s.recent) >= CLEAR_RATE) {
    return { state: { ...s, active: false, sinceOn: 0 }, change: 'off' }
  }
  return { state: s, change: null }
}
