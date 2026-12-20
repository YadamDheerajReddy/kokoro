// Integration: CheckinService + BubbleController against in-memory SQLite with real migrations.
// Acceptance (Phase 2): answering, dismissing and ignoring each write the correct outcome;
// three dismissals in a row turn back-off on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openMemoryDatabase } from '../src/main/db/connection'
import { SettingsRepo } from '../src/main/db/repos/settingsRepo'
import { EventsRepo } from '../src/main/db/repos/eventsRepo'
import { CheckinsRepo } from '../src/main/db/repos/checkinsRepo'
import { TasksRepo } from '../src/main/db/repos/tasksRepo'
import { ProjectsRepo } from '../src/main/db/repos/projectsRepo'
import { FakeClock, localDay } from '../src/main/core/clock'
import { EventBus } from '../src/main/core/eventBus'
import { Scheduler, type QueuedRequest } from '../src/main/core/scheduler'
import { TemplatePicker } from '../src/main/ai/templates'
import { CheckinService, taskKey } from '../src/main/services/checkins'
import { BubbleController, type BubbleView } from '../src/main/services/bubbles'
import type { BubbleShowPayload } from '../src/shared/types'

vi.mock('../src/main/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

function setup() {
  const db = openMemoryDatabase()
  const clock = new FakeClock(new Date(2026, 11, 21, 11, 0)) // Monday 11:00
  const settings = new SettingsRepo(db)
  const events = new EventsRepo(db, clock)
  const checkinsRepo = new CheckinsRepo(db, clock)
  const tasks = new TasksRepo(db)
  const projects = new ProjectsRepo(db)
  const checkins = new CheckinService({
    clock,
    settings,
    checkins: checkinsRepo,
    tasks,
    projects,
    templates: new TemplatePicker(() => 0),
    random: () => 0.5
  })
  const sent: BubbleShowPayload[] = []
  const view: BubbleView = {
    send: (p) => sent.push(p),
    hide: vi.fn(),
    setTalking: vi.fn(),
    setBackoff: vi.fn(),
    releaseFocus: vi.fn()
  }
  const bubbles = new BubbleController({
    clock,
    bus: new EventBus(),
    events,
    settings,
    checkins,
    view
  })
  const scheduler = new Scheduler(clock, () => ({ decision: 'ALLOW', reason: 'ok' }), bubbles)
  const show = (kind: 'pulse' | 'mood', meta: Record<string, unknown> = {}): BubbleShowPayload => {
    scheduler.enqueue({ kind, meta })
    const r = scheduler.tick() as QueuedRequest
    expect(r?.kind).toBe(kind)
    return sent[sent.length - 1]!
  }
  const rows = () => checkinsRepo.listDay(localDay(clock.now()))
  return { db, clock, settings, events, bubbles, view, show, rows, scheduler }
}

let ctx: ReturnType<typeof setup>
beforeEach(() => {
  ctx = setup()
})
afterEach(() => ctx.db.close())

describe('pulse outcomes', () => {
  it('a typed answer writes outcome=answered with the text, task key and Unsorted project', () => {
    const b = ctx.show('pulse')
    expect(b.text).toBe('What are you working on right now?')
    ctx.bubbles.respond({
      id: b.id,
      action: 'reply',
      value: 'Fixing the payroll validation',
      typed: true
    })
    const [row] = ctx.rows()
    expect(row).toMatchObject({
      type: 'pulse',
      outcome: 'answered',
      answer: 'Fixing the payroll validation',
      prompt: 'What are you working on right now?'
    })
    expect(row!.projectId).not.toBeNull()
  })

  it('a dismissal writes outcome=dismissed and a dismiss event', () => {
    const b = ctx.show('pulse')
    ctx.bubbles.respond({ id: b.id, action: 'dismiss' })
    expect(ctx.rows()[0]).toMatchObject({ outcome: 'dismissed', answer: null })
    expect(ctx.events.listByKindSince('dismiss', '2000-01-01T00:00:00Z')).toHaveLength(1)
  })

  it('a 45 s timeout writes outcome=ignored and an ignore event', () => {
    const b = ctx.show('pulse')
    ctx.bubbles.respond({ id: b.id, action: 'timeout' })
    expect(ctx.rows()[0]).toMatchObject({ outcome: 'ignored' })
    expect(ctx.events.listByKindSince('ignore', '2000-01-01T00:00:00Z')).toHaveLength(1)
  })

  it('logs bubble_shown for every bubble and keeps the 20-minute clock', () => {
    ctx.show('pulse')
    expect(ctx.events.listByKindSince('bubble_shown', '2000-01-01T00:00:00Z')).toHaveLength(1)
    expect(ctx.bubbles.lastBubbleAt?.getTime()).toBe(ctx.clock.now().getTime())
  })

  it('reschedules the next pulse 60–90 min later (Balanced) after any outcome', () => {
    const b = ctx.show('pulse')
    ctx.bubbles.respond({ id: b.id, action: 'dismiss' })
    const next = new Date(ctx.settings.get('sched.nextPulseAt')!)
    expect((next.getTime() - ctx.clock.now().getTime()) / 60_000).toBe(75) // random 0.5
  })

  it('offers the last answer as a quick reply next time', () => {
    const b1 = ctx.show('pulse')
    ctx.bubbles.respond({ id: b1.id, action: 'reply', value: 'Portfolio site', typed: true })
    ctx.clock.advanceMinutes(80)
    const b2 = ctx.show('pulse')
    expect(b2.quickReplies.map((r) => r.label)).toEqual(['Portfolio site', 'Something else…'])
    ctx.bubbles.respond({ id: b2.id, action: 'reply', value: b2.quickReplies[0]!.value })
    expect(ctx.rows()[1]).toMatchObject({ outcome: 'answered', answer: 'Portfolio site' })
  })

  it('ignores stale or duplicate responses', () => {
    const b = ctx.show('pulse')
    ctx.bubbles.respond({ id: 'nope', action: 'dismiss' })
    expect(ctx.rows()).toHaveLength(0)
    ctx.bubbles.respond({ id: b.id, action: 'dismiss' })
    ctx.bubbles.respond({ id: b.id, action: 'reply', value: 'x', typed: true })
    expect(ctx.rows()).toHaveLength(1)
  })
})

describe('mood outcomes', () => {
  it('shows 4 emoji buttons and stores the mood 1–4', () => {
    const b = ctx.show('mood', { slot: 0 })
    expect(b.quickReplies.map((r) => r.ariaLabel)).toEqual(['Exhausted', 'Meh', 'Good', 'Great'])
    ctx.bubbles.respond({ id: b.id, action: 'reply', value: 'mood:3' })
    expect(ctx.rows()[0]).toMatchObject({ type: 'mood', mood: 3, answer: '🙂' })
    expect(ctx.settings.get('sched.moodSlotsDone')).toEqual({ day: '2026-12-21', slots: [0] })
  })

  it('switches to softer pulse text after two 😫 answers in a row', () => {
    for (const slot of [0, 1]) {
      const b = ctx.show('mood', { slot })
      ctx.bubbles.respond({ id: b.id, action: 'reply', value: 'mood:1' })
    }
    const b = ctx.show('pulse')
    expect(b.text).toMatch(/Rough day\? Small steps\./)
  })
})

describe('back-off through the bubble controller', () => {
  it('three dismissals in a row turn it on and shrink the character', () => {
    for (let i = 0; i < 3; i++) {
      const b = ctx.show('pulse')
      ctx.bubbles.respond({ id: b.id, action: 'dismiss' })
    }
    expect(ctx.bubbles.backoffActive()).toBe(true)
    expect(ctx.view.setBackoff).toHaveBeenCalledWith(true)
    expect(ctx.events.listByKindSince('backoff_on', '2000-01-01T00:00:00Z')).toHaveLength(1)
  })

  it('closing quietly (snooze) does not count toward back-off', () => {
    for (let i = 0; i < 3; i++) {
      ctx.show('pulse')
      ctx.bubbles.closeQuietly()
    }
    expect(ctx.bubbles.backoffActive()).toBe(false)
    expect(ctx.rows().every((r) => r.outcome === 'dismissed')).toBe(true)
  })
})

describe('mood slots', () => {
  it('raises one mood check per window at a minute inside the window', () => {
    const { settings } = ctx
    const svc = new CheckinService({
      clock: ctx.clock,
      settings,
      checkins: new CheckinsRepo(ctx.db, ctx.clock),
      tasks: new TasksRepo(ctx.db),
      projects: new ProjectsRepo(ctx.db),
      templates: new TemplatePicker()
    })
    const day = new Date(2026, 11, 21)
    const due: number[] = []
    for (let m = 0; m < 24 * 60; m++) {
      const now = new Date(day.getTime() + m * 60_000)
      if (svc.moodChecker(now)) due.push(m)
    }
    // Due minutes fall inside 11:00–12:30, 15:00–16:30 and 18:00–19:30.
    const inWindow = (m: number) =>
      (m >= 660 && m < 750) || (m >= 900 && m < 990) || (m >= 1080 && m < 1170)
    expect(due.length).toBeGreaterThan(0)
    expect(due.every(inWindow)).toBe(true)
    expect(new Set(due.map((m) => (m < 800 ? 0 : m < 1000 ? 1 : 2))).size).toBe(3)
  })
})

describe('taskKey', () => {
  it('lowercases and removes stop-words and punctuation', () => {
    expect(taskKey("I'm still working on the Payroll validation!")).toBe('payroll validation')
    expect(taskKey('the and of')).toBeNull()
  })
})
