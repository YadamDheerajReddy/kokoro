import { describe, expect, it } from 'vitest'
import {
  backoffForDay,
  recordOutcome,
  responseRate,
  trailingDismissWeight,
  type BackoffState
} from '../src/main/core/backoff'
import type { Outcome } from '../src/shared/types'

const DAY = '2026-12-21'

function run(outcomes: Outcome[], start: BackoffState | null = null) {
  let state = start
  const changes: (string | null)[] = []
  for (const o of outcomes) {
    const r = recordOutcome(state, o, DAY)
    state = r.state
    changes.push(r.change)
  }
  return { state: state!, changes }
}

describe('back-off', () => {
  it('turns on after 3 dismissals in a row', () => {
    const { state, changes } = run(['dismissed', 'dismissed', 'dismissed'])
    expect(state.active).toBe(true)
    expect(changes).toEqual([null, null, 'on'])
  })

  it('does not turn on when an answer breaks the run', () => {
    expect(run(['dismissed', 'dismissed', 'answered', 'dismissed']).state.active).toBe(false)
  })

  it('counts an ignored bubble as half a dismissal', () => {
    expect(trailingDismissWeight(['dismissed', 'ignored', 'ignored'])).toBe(2)
    expect(run(['dismissed', 'dismissed', 'ignored']).state.active).toBe(false)
    expect(run(['dismissed', 'dismissed', 'ignored', 'ignored']).state.active).toBe(true)
    expect(run(Array<Outcome>(6).fill('ignored')).state.active).toBe(true)
  })

  it('keeps only the last 10 outcomes', () => {
    const { state } = run(Array<Outcome>(14).fill('answered'))
    expect(state.recent).toHaveLength(10)
  })

  it('does not switch off immediately even if older answers fill the window', () => {
    const answers = Array<Outcome>(7).fill('answered')
    const { state } = run([...answers, 'dismissed', 'dismissed', 'dismissed'])
    expect(state.active).toBe(true)
    expect(responseRate(state.recent)).toBeGreaterThanOrEqual(0.6)
    expect(run(['answered'], state).state.active).toBe(true) // only 1 new outcome so far
  })

  it('switches off once the response rate is back to ≥ 60%', () => {
    const answers = Array<Outcome>(7).fill('answered')
    const on = run([...answers, 'dismissed', 'dismissed', 'dismissed']).state
    const { state, changes } = run(['answered', 'answered', 'answered'], on)
    expect(state.active).toBe(false)
    expect(changes).toEqual([null, null, 'off'])
  })

  it('stays on while the user keeps dismissing', () => {
    const { state } = run(Array<Outcome>(10).fill('dismissed'))
    expect(state.active).toBe(true)
  })

  it('resets on a new day (back-off lasts until midnight)', () => {
    const on = run(['dismissed', 'dismissed', 'dismissed']).state
    const next = backoffForDay(on, '2026-12-22')
    expect(next).toEqual({ day: '2026-12-22', active: false, recent: [], sinceOn: 0 })
  })
})
