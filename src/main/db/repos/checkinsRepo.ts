// Check-ins: every bubble answer that is data (Backend Schema §3).
import type { DB } from '../connection'
import type { Clock } from '../../core/clock'
import { localDay } from '../../core/clock'
import type { CheckinType, CheckinView, Outcome } from '@shared/types'

export interface NewCheckin {
  type: CheckinType
  prompt: string
  answer?: string | null
  outcome: Outcome
  mood?: number | null
  taskId?: number | null
  projectId?: number | null
  taskKey?: string | null
  memoryId?: number | null
}

interface Row {
  id: number
  type: CheckinType
  prompt: string
  answer: string | null
  outcome: Outcome
  mood: number | null
  task_id: number | null
  project_id: number | null
  task_key: string | null
  created_at: string
}

export class CheckinsRepo {
  private readonly insertStmt
  private readonly byDay
  private readonly lastAnsweredOfType
  private readonly recentMoods

  constructor(
    db: DB,
    private readonly clock: Clock
  ) {
    this.insertStmt = db.prepare(
      `INSERT INTO checkins (type, prompt, answer, outcome, mood, task_id, project_id, task_key,
         memory_id, day, created_at)
       VALUES (@type, @prompt, @answer, @outcome, @mood, @taskId, @projectId, @taskKey,
         @memoryId, @day, @createdAt)`
    )
    this.byDay = db.prepare<[string], Row>(
      'SELECT * FROM checkins WHERE day = ? ORDER BY created_at, id'
    )
    this.lastAnsweredOfType = db.prepare<[string], Row>(
      `SELECT * FROM checkins WHERE type = ? AND outcome = 'answered' AND answer IS NOT NULL
       ORDER BY created_at DESC, id DESC LIMIT 1`
    )
    this.recentMoods = db.prepare<[string, number], { mood: number }>(
      `SELECT mood FROM checkins WHERE type = 'mood' AND outcome = 'answered' AND day = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`
    )
  }

  insert(c: NewCheckin): number {
    const now = this.clock.now()
    const res = this.insertStmt.run({
      type: c.type,
      prompt: c.prompt,
      answer: c.answer ?? null,
      outcome: c.outcome,
      mood: c.mood ?? null,
      taskId: c.taskId ?? null,
      projectId: c.projectId ?? null,
      taskKey: c.taskKey ?? null,
      memoryId: c.memoryId ?? null,
      day: localDay(now),
      createdAt: now.toISOString()
    })
    return Number(res.lastInsertRowid)
  }

  listDay(day: string): CheckinView[] {
    return this.byDay.all(day).map(toView)
  }

  lastAnswer(type: CheckinType): string | null {
    return this.lastAnsweredOfType.get(type)?.answer ?? null
  }

  /** Most recent answered moods today, newest first. */
  latestMoods(day: string, limit: number): number[] {
    return this.recentMoods.all(day, limit).map((r) => r.mood)
  }
}

function toView(r: Row): CheckinView {
  return {
    id: r.id,
    type: r.type,
    prompt: r.prompt,
    answer: r.answer,
    outcome: r.outcome,
    mood: r.mood,
    taskId: r.task_id,
    projectId: r.project_id,
    createdAt: r.created_at
  }
}
