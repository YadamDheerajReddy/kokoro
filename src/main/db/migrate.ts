// Migration runner (Backend Schema §9). Current version lives in PRAGMA user_version.
// Each migration runs inside one transaction; on failure it rolls back and throws.
import type Database from 'better-sqlite3'
import { MIGRATIONS, type Migration } from './migrations'

export interface MigrateOptions {
  migrations?: Migration[]
  /** Called once with the current version before any pending migration runs (for backups). */
  beforeMigrate?: (fromVersion: number, toVersion: number) => void
}

export interface MigrateResult {
  from: number
  to: number
  applied: string[]
}

export function getUserVersion(db: Database.Database): number {
  return db.pragma('user_version', { simple: true }) as number
}

export function runMigrations(db: Database.Database, opts: MigrateOptions = {}): MigrateResult {
  const migrations = [...(opts.migrations ?? MIGRATIONS)].sort((a, b) => a.version - b.version)
  const from = getUserVersion(db)
  const pending = migrations.filter((m) => m.version > from)
  const applied: string[] = []
  if (pending.length === 0) return { from, to: from, applied }

  const target = pending[pending.length - 1]!.version
  opts.beforeMigrate?.(from, target)

  for (const m of pending) {
    const apply = db.transaction(() => {
      db.exec(m.sql)
      // Enforce the version even if the file forgot its trailing PRAGMA.
      db.pragma(`user_version = ${m.version}`)
    })
    try {
      apply()
      applied.push(m.name)
    } catch (err) {
      throw new MigrationError(m, err)
    }
  }
  return { from, to: getUserVersion(db), applied }
}

export class MigrationError extends Error {
  constructor(
    readonly migration: Migration,
    override readonly cause: unknown
  ) {
    super(`Migration ${migration.name} failed: ${cause instanceof Error ? cause.message : cause}`)
    this.name = 'MigrationError'
  }
}
