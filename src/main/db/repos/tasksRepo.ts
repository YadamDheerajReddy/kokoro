// Tasks (Backend Schema §3). Phase 2 only reads open top-3 tasks for pulse quick replies;
// full CRUD arrives with the Today page in Phase 3.
import type { DB } from '../connection'

export interface TaskLite {
  id: number
  title: string
  projectId: number | null
}

export class TasksRepo {
  private readonly openTop3
  private readonly byId

  constructor(db: DB) {
    this.openTop3 = db.prepare<[string], { id: number; title: string; project_id: number | null }>(
      `SELECT id, title, project_id FROM tasks
       WHERE date = ? AND is_top3 = 1 AND done_at IS NULL ORDER BY position, id`
    )
    this.byId = db.prepare<[number], { id: number; title: string; project_id: number | null }>(
      'SELECT id, title, project_id FROM tasks WHERE id = ?'
    )
  }

  listOpenTop3(day: string): TaskLite[] {
    return this.openTop3
      .all(day)
      .map((r) => ({ id: r.id, title: r.title, projectId: r.project_id }))
  }

  get(id: number): TaskLite | null {
    const r = this.byId.get(id)
    return r ? { id: r.id, title: r.title, projectId: r.project_id } : null
  }
}
