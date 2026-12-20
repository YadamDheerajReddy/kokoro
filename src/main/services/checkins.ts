// Check-ins service (TRD §6, App Flow §5–6): pulse and mood due-checkers, bubble content and
// saving every outcome as a checkins row. Body and late-night arrive in Phase 6.
import { MODE_TABLE, type BubbleKind } from '@shared/constants'
import { OTHER_REPLY, type CheckinType, type Outcome, type QuickReply } from '@shared/types'
import type { Clock } from '../core/clock'
import { localDay } from '../core/clock'
import type { DueChecker, QueuedRequest } from '../core/scheduler'
import { moodSlots } from '../core/workHours'
import type { TemplatePicker } from '../ai/templates'
import type { CheckinsRepo } from '../db/repos/checkinsRepo'
import type { ProjectsRepo } from '../db/repos/projectsRepo'
import type { SettingsRepo } from '../db/repos/settingsRepo'
import type { TasksRepo } from '../db/repos/tasksRepo'

export interface BubbleSpec {
  kind: BubbleKind
  text: string
  quickReplies: QuickReply[]
  allowText: boolean
  emojiReplies?: boolean
  /** checkins.type to write for this bubble's outcome (null = not a check-in). */
  checkinType: CheckinType | null
}

export interface ReplyInput {
  value: string
  typed: boolean
}

export const MOODS: { value: number; emoji: string; label: string }[] = [
  { value: 1, emoji: '😫', label: 'Exhausted' },
  { value: 2, emoji: '😐', label: 'Meh' },
  { value: 3, emoji: '🙂', label: 'Good' },
  { value: 4, emoji: '😄', label: 'Great' }
]

const MAX_ANSWER = 500
const MAX_REPLY_LABEL = 40

const STOP_WORDS = new Set(
  (
    "a an the on in at to for of and or with my me i im i'm am is are was were be been " +
    'it its this that these those some just still again also now right currently ' +
    'working work doing do on bit little more about from by up into stuff thing things'
  ).split(' ')
)

/** Normalised text for stuck detection (TRD §6.2): lowercase, punctuation and stop-words out. */
export function taskKey(text: string): string | null {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
  return words.length ? words.join(' ') : null
}

const truncate = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export interface CheckinDeps {
  clock: Clock
  settings: SettingsRepo
  checkins: CheckinsRepo
  tasks: TasksRepo
  projects: ProjectsRepo
  templates: TemplatePicker
  random?: () => number
}

export class CheckinService {
  private readonly random: () => number

  constructor(private readonly d: CheckinDeps) {
    this.random = d.random ?? Math.random
  }

  // ---------- scheduling ----------

  /** Pulse is due when now ≥ sched.nextPulseAt (TRD §5.2). */
  readonly pulseChecker: DueChecker = (now) => {
    const next = this.d.settings.get('sched.nextPulseAt')
    if (!next) {
      this.schedulePulse(now)
      return null
    }
    return now.getTime() >= new Date(next).getTime() ? { kind: 'pulse' } : null
  }

  /** One mood check per window at a stable random minute (TRD §5.2). */
  readonly moodChecker: DueChecker = (now) => {
    const done = this.moodSlotsDone(localDay(now))
    const slots = moodSlots(now, this.d.settings.get('workHours').start)
    for (const slot of slots) {
      if (done.includes(slot.index)) continue
      if (now >= slot.dueAt && now < slot.end) {
        return { kind: 'mood', expiresAt: slot.end, meta: { slot: slot.index } }
      }
    }
    return null
  }

  /** next pulse = from + random(mode.min, mode.max) minutes. */
  schedulePulse(from: Date): Date {
    const { pulseMin, pulseMax } = MODE_TABLE[this.d.settings.get('mode')]
    const minutes = pulseMin + this.random() * (pulseMax - pulseMin)
    const next = new Date(from.getTime() + Math.round(minutes * 60_000))
    this.d.settings.set('sched.nextPulseAt', next.toISOString())
    return next
  }

  /** A request left the queue without being shown (out of hours, window closed…). */
  onDropped(req: QueuedRequest): void {
    if (req.kind === 'pulse') this.schedulePulse(this.d.clock.now())
    if (req.kind === 'mood') this.markMoodSlotDone(req)
  }

  // ---------- bubble content ----------

  build(req: QueuedRequest): BubbleSpec | null {
    switch (req.kind) {
      case 'pulse':
        return this.buildPulse()
      case 'mood':
        return {
          kind: 'mood',
          text: this.d.templates.pick('mood'),
          quickReplies: MOODS.map((m) => ({
            label: m.emoji,
            value: `mood:${m.value}`,
            ariaLabel: m.label
          })),
          allowText: false,
          emojiReplies: true,
          checkinType: 'mood'
        }
      default:
        return null
    }
  }

  private buildPulse(): BubbleSpec {
    const day = localDay(this.d.clock.now())
    const rough = this.d.checkins.latestMoods(day, 2)
    const soft = rough.length === 2 && rough.every((m) => m === 1)

    const replies: QuickReply[] = this.d.tasks
      .listOpenTop3(day)
      .slice(0, 2)
      .map((t) => ({ label: truncate(t.title, MAX_REPLY_LABEL), value: `task:${t.id}` }))

    const last = this.d.checkins.lastAnswer('pulse')
    const known = new Set(replies.map((r) => r.label.toLowerCase()))
    if (last && !known.has(truncate(last, MAX_REPLY_LABEL).toLowerCase())) {
      replies.push({ label: truncate(last, MAX_REPLY_LABEL), value: `text:${last}` })
    }
    replies.push({ label: 'Something else…', value: OTHER_REPLY })

    return {
      kind: 'pulse',
      text: this.d.templates.pick(soft ? 'pulseSoft' : 'pulse'),
      quickReplies: replies,
      allowText: false,
      checkinType: 'pulse'
    }
  }

  // ---------- outcomes ----------

  /** Saves the checkins row for this outcome and updates scheduling state. */
  onOutcome(
    req: QueuedRequest,
    spec: BubbleSpec,
    outcome: Outcome,
    reply?: ReplyInput
  ): number | null {
    let id: number | null = null
    if (req.kind === 'pulse') {
      id = this.savePulse(spec, outcome, reply)
      this.schedulePulse(this.d.clock.now())
    } else if (req.kind === 'mood') {
      id = this.saveMood(spec, outcome, reply)
      this.markMoodSlotDone(req)
    }
    return id
  }

  private savePulse(spec: BubbleSpec, outcome: Outcome, reply?: ReplyInput): number {
    const base = { type: 'pulse' as const, prompt: spec.text, outcome }
    if (outcome !== 'answered' || !reply) return this.d.checkins.insert(base)

    const taskMatch = /^task:(\d+)$/.exec(reply.value)
    if (taskMatch && !reply.typed) {
      const task = this.d.tasks.get(Number(taskMatch[1]))
      if (task) {
        return this.d.checkins.insert({
          ...base,
          answer: task.title,
          taskId: task.id,
          projectId: task.projectId ?? this.d.projects.matchByKeywords(task.title),
          taskKey: `task:${task.id}`
        })
      }
    }

    const text = (reply.typed ? reply.value : reply.value.replace(/^text:/, ''))
      .trim()
      .slice(0, MAX_ANSWER)
    if (!text) return this.d.checkins.insert({ ...base, outcome: 'dismissed' })
    return this.d.checkins.insert({
      ...base,
      answer: text,
      projectId: this.d.projects.matchByKeywords(text),
      taskKey: taskKey(text)
    })
  }

  private saveMood(spec: BubbleSpec, outcome: Outcome, reply?: ReplyInput): number {
    const base = { type: 'mood' as const, prompt: spec.text, outcome }
    const m = reply && /^mood:([1-4])$/.exec(reply.value)
    if (outcome !== 'answered' || !m) return this.d.checkins.insert(base)
    const mood = MOODS.find((x) => x.value === Number(m[1]))!
    return this.d.checkins.insert({ ...base, answer: mood.emoji, mood: mood.value })
  }

  private moodSlotsDone(day: string): number[] {
    const saved = this.d.settings.get('sched.moodSlotsDone')
    return saved && saved.day === day ? saved.slots : []
  }

  private markMoodSlotDone(req: QueuedRequest): void {
    const slot = req.meta['slot']
    if (typeof slot !== 'number') return
    const day = localDay(this.d.clock.now())
    const slots = this.moodSlotsDone(day)
    if (!slots.includes(slot)) {
      this.d.settings.set('sched.moodSlotsDone', { day, slots: [...slots, slot] })
    }
  }
}
