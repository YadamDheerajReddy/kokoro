// Rules engine (pop-up gate) — TRD §5.3 and App Flow §3. Written before the implementation.
import { describe, expect, it } from 'vitest'
import { canShow, type RuleState } from '../src/main/core/rules'
import type { BubbleKind } from '../src/shared/constants'

// Monday 21 Dec 2026, 11:00 local — inside default work hours (Mon–Fri 09:30–18:30).
const MON_11 = new Date(2026, 11, 21, 11, 0)

function state(over: Partial<RuleState> = {}): RuleState {
  return {
    paused: false,
    focusActive: false,
    snoozeUntil: null,
    lastBubbleAt: null,
    backoffActive: false,
    userAway: false,
    workDays: [1, 2, 3, 4, 5],
    workHours: { start: '09:30', end: '18:30' },
    isFullscreen: () => false,
    random: () => 0.99,
    ...over
  }
}

const req = (kind: BubbleKind, createdAt = MON_11) => ({ kind, createdAt })
const minsBefore = (d: Date, m: number) => new Date(d.getTime() - m * 60_000)

describe('canShow', () => {
  it('allows a pulse in normal conditions', () => {
    expect(canShow(req('pulse'), state(), MON_11).decision).toBe('ALLOW')
  })

  describe('privacy pause', () => {
    it('defers everything while paused', () => {
      for (const kind of ['pulse', 'welcome_back', 'morning'] as const) {
        expect(canShow(req(kind), state({ paused: true }), MON_11).decision).toBe('DEFER')
      }
    })
  })

  describe('focus', () => {
    it('allows focus_drift only while focus is active', () => {
      expect(canShow(req('focus_drift'), state({ focusActive: true }), MON_11).decision).toBe(
        'ALLOW'
      )
      expect(canShow(req('focus_drift'), state(), MON_11).decision).toBe('DROP')
    })

    it('defers every other bubble during focus, even welcome back', () => {
      for (const kind of ['pulse', 'mood', 'welcome_back', 'wrapup'] as const) {
        expect(canShow(req(kind), state({ focusActive: true }), MON_11).decision).toBe('DEFER')
      }
    })

    it('focus drift ignores the 20-minute rule', () => {
      const s = state({ focusActive: true, lastBubbleAt: minsBefore(MON_11, 2) })
      expect(canShow(req('focus_drift'), s, MON_11).decision).toBe('ALLOW')
    })
  })

  describe('snooze (leave me alone)', () => {
    it('defers while snoozed, including welcome back and morning', () => {
      const s = state({ snoozeUntil: new Date(MON_11.getTime() + 60 * 60_000) })
      for (const kind of ['pulse', 'welcome_back', 'morning'] as const) {
        expect(canShow(req(kind), s, MON_11).decision).toBe('DEFER')
      }
    })

    it('allows again once the snooze has ended', () => {
      const s = state({ snoozeUntil: minsBefore(MON_11, 1) })
      expect(canShow(req('pulse'), s, MON_11).decision).toBe('ALLOW')
    })
  })

  describe('work hours', () => {
    it('drops a pulse before work starts', () => {
      expect(canShow(req('pulse'), state(), new Date(2026, 11, 21, 8, 0)).decision).toBe('DROP')
    })

    it('drops a pulse at the exact end time and allows at the exact start time', () => {
      expect(canShow(req('pulse'), state(), new Date(2026, 11, 21, 18, 30)).decision).toBe('DROP')
      expect(canShow(req('pulse'), state(), new Date(2026, 11, 21, 9, 30)).decision).toBe('ALLOW')
    })

    it('drops a pulse on a weekend', () => {
      const sat = new Date(2026, 11, 26, 11, 0)
      expect(canShow(req('pulse'), state(), sat).decision).toBe('DROP')
    })

    it('lets morning, wrapup, late_night and welcome_back through outside work hours', () => {
      const late = new Date(2026, 11, 21, 23, 30)
      for (const kind of ['morning', 'wrapup', 'late_night', 'welcome_back'] as const) {
        expect(canShow(req(kind), state(), late).decision).toBe('ALLOW')
      }
    })

    it('handles work hours that cross midnight', () => {
      const s = state({ workHours: { start: '22:00', end: '06:00' } })
      expect(canShow(req('pulse'), s, new Date(2026, 11, 21, 23, 0)).decision).toBe('ALLOW')
      expect(canShow(req('pulse'), s, new Date(2026, 11, 22, 2, 0)).decision).toBe('ALLOW')
      expect(canShow(req('pulse'), s, new Date(2026, 11, 21, 12, 0)).decision).toBe('DROP')
    })
  })

  describe('20-minute rule', () => {
    it('defers when a bubble was shown less than 20 minutes ago', () => {
      const s = state({ lastBubbleAt: minsBefore(MON_11, 19) })
      expect(canShow(req('pulse'), s, MON_11).decision).toBe('DEFER')
    })

    it('allows at exactly 20 minutes', () => {
      const s = state({ lastBubbleAt: minsBefore(MON_11, 20) })
      expect(canShow(req('pulse'), s, MON_11).decision).toBe('ALLOW')
    })

    it('does not apply to welcome back', () => {
      const s = state({ lastBubbleAt: minsBefore(MON_11, 1) })
      expect(canShow(req('welcome_back'), s, MON_11).decision).toBe('ALLOW')
    })
  })

  describe('back-off', () => {
    it('defers by 20 minutes about half of the time', () => {
      expect(
        canShow(req('pulse'), state({ backoffActive: true, random: () => 0.2 }), MON_11).decision
      ).toBe('DEFER_LONG')
      expect(
        canShow(req('pulse'), state({ backoffActive: true, random: () => 0.7 }), MON_11).decision
      ).toBe('ALLOW')
    })

    it('never applies to welcome back', () => {
      const s = state({ backoffActive: true, random: () => 0 })
      expect(canShow(req('welcome_back'), s, MON_11).decision).toBe('ALLOW')
    })
  })

  describe('full screen (checked last, just-in-time)', () => {
    it('defers and reports fullscreen so the caller can log fullscreen_skip', () => {
      const r = canShow(req('pulse'), state({ isFullscreen: () => true }), MON_11)
      expect(r).toEqual({ decision: 'DEFER', reason: 'fullscreen' })
    })

    it('is not even called when an earlier rule already blocks', () => {
      let called = false
      const s = state({
        snoozeUntil: new Date(MON_11.getTime() + 60_000),
        isFullscreen: () => ((called = true), true)
      })
      canShow(req('pulse'), s, MON_11)
      expect(called).toBe(false)
    })
  })

  describe('user away', () => {
    it('defers while the user is away from the computer', () => {
      expect(canShow(req('pulse'), state({ userAway: true }), MON_11).decision).toBe('DEFER')
    })
  })

  describe('body requests', () => {
    it('are dropped when more than 30 minutes late', () => {
      const r = req('body', minsBefore(MON_11, 31))
      expect(canShow(r, state({ snoozeUntil: new Date(MON_11.getTime() + 1) }), MON_11)).toEqual({
        decision: 'DROP',
        reason: 'stale'
      })
    })
  })
})
