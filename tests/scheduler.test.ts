import { describe, expect, it, vi } from 'vitest'
import { FakeClock } from '../src/main/core/clock'
import { Scheduler, type QueuedRequest } from '../src/main/core/scheduler'
import { canShow, type GateResult, type RuleState } from '../src/main/core/rules'

function setup(gateFn?: (req: QueuedRequest, now: Date) => GateResult) {
  const clock = new FakeClock(new Date(2026, 11, 21, 11, 0))
  let busy = false
  const shown: QueuedRequest[] = []
  const presenter = {
    isBusy: () => busy,
    show: vi.fn((req: QueuedRequest) => {
      shown.push(req)
      return true
    })
  }
  const onDropped = vi.fn()
  const onDeferred = vi.fn()
  const gate = gateFn ?? ((): GateResult => ({ decision: 'ALLOW', reason: 'ok' }))
  const s = new Scheduler(clock, gate, presenter, { onDropped, onDeferred })
  return { s, clock, shown, onDropped, onDeferred, setBusy: (b: boolean) => (busy = b) }
}

describe('Scheduler', () => {
  it('shows at most one bubble per tick, highest priority first', () => {
    const { s, shown } = setup()
    s.enqueue({ kind: 'mood' })
    s.enqueue({ kind: 'welcome_back' })
    s.enqueue({ kind: 'pulse' })
    expect(s.tick()?.kind).toBe('welcome_back')
    expect(shown).toHaveLength(1)
    expect(s.tick()?.kind).toBe('pulse')
    expect(s.tick()?.kind).toBe('mood')
  })

  it('keeps one request per kind', () => {
    const { s } = setup()
    s.enqueue({ kind: 'pulse' })
    expect(s.enqueue({ kind: 'pulse' })).toBeNull()
    expect(s.pending()).toHaveLength(1)
  })

  it('collects requests from due-checkers on each tick', () => {
    const { s, shown } = setup()
    let due = false
    s.register(() => (due ? { kind: 'pulse' } : null))
    expect(s.tick()).toBeNull()
    due = true
    expect(s.tick()?.kind).toBe('pulse')
    expect(shown).toHaveLength(1)
  })

  it('does nothing while a bubble is open', () => {
    const { s, setBusy } = setup()
    s.enqueue({ kind: 'pulse' })
    setBusy(true)
    expect(s.tick()).toBeNull()
    expect(s.pending()).toHaveLength(1)
  })

  it('DEFER keeps the request for the next tick', () => {
    let decision: GateResult['decision'] = 'DEFER'
    const { s, onDeferred } = setup(() => ({ decision, reason: 'too_soon' }))
    s.enqueue({ kind: 'pulse' })
    expect(s.tick()).toBeNull()
    expect(onDeferred).toHaveBeenCalledOnce()
    decision = 'ALLOW'
    expect(s.tick()?.kind).toBe('pulse')
  })

  it('DEFER_LONG skips the request for 20 minutes', () => {
    let decision: GateResult['decision'] = 'DEFER_LONG'
    const { s, clock } = setup(() => ({ decision, reason: 'backoff' }))
    s.enqueue({ kind: 'pulse' })
    s.tick()
    decision = 'ALLOW'
    clock.advanceMinutes(19)
    expect(s.tick()).toBeNull()
    clock.advanceMinutes(1)
    expect(s.tick()?.kind).toBe('pulse')
  })

  it('DROP removes the request and reports why', () => {
    const { s, onDropped } = setup(() => ({ decision: 'DROP', reason: 'out_of_hours' }))
    s.enqueue({ kind: 'pulse' })
    s.tick()
    expect(s.pending()).toHaveLength(0)
    expect(onDropped).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'pulse' }),
      'out_of_hours'
    )
  })

  it('drops requests whose window has closed', () => {
    const { s, clock, onDropped } = setup(() => ({ decision: 'DEFER', reason: 'too_soon' }))
    s.enqueue({ kind: 'mood', expiresAt: new Date(clock.now().getTime() + 5 * 60_000) })
    clock.advanceMinutes(5)
    s.tick()
    expect(s.pending()).toHaveLength(0)
    expect(onDropped).toHaveBeenCalledWith(expect.objectContaining({ kind: 'mood' }), 'expired')
  })

  it('with the real gate: never two bubbles within 20 minutes', () => {
    let lastBubbleAt: Date | null = null
    const ruleState = (): RuleState => ({
      paused: false,
      focusActive: false,
      snoozeUntil: null,
      lastBubbleAt,
      backoffActive: false,
      userAway: false,
      workDays: [1, 2, 3, 4, 5],
      workHours: { start: '09:30', end: '18:30' },
      isFullscreen: () => false,
      random: () => 1
    })
    const { s, clock, shown } = setup((req, now) => canShow(req, ruleState(), now))
    const showTimes: number[] = []
    s.register(() => ({ kind: 'pulse' })) // always due — the worst case
    for (let i = 0; i < 6 * 120; i++) {
      // 6 hours of 30 s ticks
      const r = s.tick()
      if (r) {
        lastBubbleAt = clock.now()
        showTimes.push(clock.now().getTime())
      }
      clock.advance(30_000)
    }
    expect(shown.length).toBeGreaterThan(5)
    for (let i = 1; i < showTimes.length; i++) {
      expect(showTimes[i]! - showTimes[i - 1]!).toBeGreaterThanOrEqual(20 * 60_000)
    }
  })
})
