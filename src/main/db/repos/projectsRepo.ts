// Projects (Backend Schema §3). Phase 2: keyword matching for pulse answers (PRD §3.1);
// project CRUD arrives in Settings in Phase 3.
import type { DB } from '../connection'

export const UNSORTED = 'Unsorted'

export class ProjectsRepo {
  private readonly active
  private readonly byName

  constructor(db: DB) {
    this.active = db.prepare<[], { id: number; name: string; keywords: string }>(
      'SELECT id, name, keywords FROM projects WHERE archived = 0 ORDER BY id'
    )
    this.byName = db.prepare<[string], { id: number }>('SELECT id FROM projects WHERE name = ?')
  }

  unsortedId(): number | null {
    return this.byName.get(UNSORTED)?.id ?? null
  }

  /** First project whose keyword appears in the text (case-insensitive), else Unsorted. */
  matchByKeywords(text: string): number | null {
    const hay = text.toLowerCase()
    for (const p of this.active.all()) {
      if (p.name === UNSORTED) continue
      let keywords: unknown
      try {
        keywords = JSON.parse(p.keywords)
      } catch {
        continue
      }
      if (!Array.isArray(keywords)) continue
      if (
        keywords.some((k) => typeof k === 'string' && k.trim() && hay.includes(k.toLowerCase()))
      ) {
        return p.id
      }
    }
    return this.unsortedId()
  }
}
