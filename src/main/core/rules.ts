// Pop-up gate (TRD §5.3, App Flow §3). Pure: every input comes in through RuleState, so it is
// fully unit-tested with fixed dates. Order follows App Flow §3 (full screen checked last,
// just-in-time, because it is the only check that asks the OS).
import type { BubbleKind } from '@shared/constants'
import { inWorkHours, type WorkHours } from './workHours'

export type Decision = 'ALLOW' | 'DEFER' | 'DEFER_LONG' | 'DROP'

export type GateReason =
  | 'ok'
  | 'paused'
  | 'stale'
  | 'no_focus'
  | 'focus'
  | 'snoozed'
  | 'out_of_hours'
  | 'too_soon'
  | 'backoff'
  | 'away'
  | 'fullscreen'

export interface GateResult {
  decision: Decision
  reason: GateReason
}

export interface RuleState {
  paused: boolean
  focusActive: boolean
  snoozeUntil: Date | null
  lastBubbleAt: Date | null
  backoffActive: boolean
  /** User has been idle ≥ 10 min (no one there to read a bubble). */
  userAway: boolean
  workDays: number[]
  workHours: WorkHours
  isFullscreen: () => boolean
  random: () => number
}

export const OUT_OF_HOURS_OK: ReadonlySet<BubbleKind> = new Set([
  'morning',
  'wrapup',
  'late_night',
  'welcome_back'
])

export const MIN_GAP_MS = 20 * 60_000
export const DEFER_LONG_MS = 20 * 60_000
const BODY_MAX_LATE_MS = 30 * 60_000

const result = (decision: Decision, reason: GateReason): GateResult => ({ decision, reason })

export function canShow(
  req: { kind: BubbleKind; createdAt: Date },
  s: RuleState,
  now: Date
): GateResult {
  // Body reminders are only useful on time: more than 30 min late → drop, never defer.
  if (req.kind === 'body' && now.getTime() - req.createdAt.getTime() > BODY_MAX_LATE_MS) {
    return result('DROP', 'stale')
  }
  if (s.paused) return result('DEFER', 'paused')
  if (req.kind === 'focus_drift') {
    return s.focusActive ? result('ALLOW', 'ok') : result('DROP', 'no_focus')
  }
  if (s.focusActive) return result('DEFER', 'focus')
  if (s.snoozeUntil && s.snoozeUntil.getTime() > now.getTime()) return result('DEFER', 'snoozed')
  if (!OUT_OF_HOURS_OK.has(req.kind) && !inWorkHours(now, s.workDays, s.workHours)) {
    return result('DROP', 'out_of_hours')
  }
  if (
    req.kind !== 'welcome_back' &&
    s.lastBubbleAt &&
    now.getTime() - s.lastBubbleAt.getTime() < MIN_GAP_MS
  ) {
    return result('DEFER', 'too_soon')
  }
  if (s.backoffActive && req.kind !== 'welcome_back' && s.random() < 0.5) {
    return result('DEFER_LONG', 'backoff')
  }
  if (s.userAway) return result('DEFER', 'away')
  if (s.isFullscreen()) return result('DEFER', 'fullscreen')
  return result('ALLOW', 'ok')
}
