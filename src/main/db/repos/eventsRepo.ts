// Append-only events log (Backend Schema §3, §3.1). meta must NEVER contain window titles,
// URLs or typed text — only kinds, app names, counts and timestamps.
import type { DB } from '../connection'
import type { Clock } from '../../core/clock'

export type EventKind =
  | 'idle'
  | 'return'
  | 'lock'
  | 'unlock'
  | 'suspend'
  | 'resume'
  | 'day_start'
  | 'bubble_shown'
  | 'dismiss'
  | 'ignore'
  | 'fullscreen_skip'
  | 'snooze'
  | 'focus_drift'
  | 'backoff_on'
  | 'backoff_off'
  | 'app_start'
  | 'app_quit'

export interface EventRow {
  id: number
  kind: EventKind
  meta: Record<string, unknown>
  createdAt: string
}

export class EventsRepo {
  private readonly insert
  private readonly byKindSince

  constructor(
    db: DB,
    private readonly clock: Clock
  ) {
    this.insert = db.prepare<[string, string, string]>(
      'INSERT INTO events (kind, meta, created_at) VALUES (?, ?, ?)'
    )
    this.byKindSince = db.prepare<
      [string, string],
      { id: number; kind: string; meta: string; created_at: string }
    >(
      'SELECT id, kind, meta, created_at FROM events WHERE kind = ? AND created_at >= ? ORDER BY created_at'
    )
  }

  append(kind: EventKind, meta: Record<string, unknown> = {}): number {
    const res = this.insert.run(kind, JSON.stringify(meta), this.clock.now().toISOString())
    return Number(res.lastInsertRowid)
  }

  listByKindSince(kind: EventKind, sinceIso: string): EventRow[] {
    return this.byKindSince.all(kind, sinceIso).map((r) => ({
      id: r.id,
      kind: r.kind as EventKind,
      meta: JSON.parse(r.meta) as Record<string, unknown>,
      createdAt: r.created_at
    }))
  }
}
