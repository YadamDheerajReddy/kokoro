// Opens the local SQLite file with the pragmas from Backend Schema §1, backs it up before
// migrations (§9) and recovers from a corrupt file (TRD §10).
import Database from 'better-sqlite3'
import { copyFileSync, existsSync, renameSync } from 'node:fs'
import { runMigrations, type MigrateResult } from './migrate'

export type DB = Database.Database

export interface Logger {
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
}

const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} }

export function applyPragmas(db: DB): void {
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('synchronous = NORMAL')
  db.pragma('busy_timeout = 3000')
}

/** In-memory database with real migrations — used by tests (Implementation Plan §6). */
export function openMemoryDatabase(): DB {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  return db
}

export interface OpenResult {
  db: DB
  migration: MigrateResult
  /** Set when an unreadable file was moved aside and a fresh DB was created. */
  recoveredFrom?: string
}

export function openDatabase(filePath: string, log: Logger = silent): OpenResult {
  try {
    return openAndMigrate(filePath, log)
  } catch (err) {
    if (isMigrationFailure(err)) throw err // never discard data because of our own bad migration
    log.error('[db] open failed, moving file aside', err)
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const aside = `${filePath}.corrupt-${stamp}`
    for (const suffix of ['', '-wal', '-shm']) {
      if (existsSync(filePath + suffix)) renameSync(filePath + suffix, aside + suffix)
    }
    const res = openAndMigrate(filePath, log)
    return { ...res, recoveredFrom: aside }
  }
}

function openAndMigrate(filePath: string, log: Logger): OpenResult {
  const isNew = !existsSync(filePath)
  const db = new Database(filePath)
  try {
    applyPragmas(db)
    db.prepare('SELECT count(*) FROM sqlite_master').get() // throws early on a corrupt file
    const migration = runMigrations(db, {
      beforeMigrate: (from, to) => {
        if (isNew || from === 0) return
        const backup = `${filePath}.bak-v${from}`
        log.info(`[db] backing up v${from} before migrating to v${to}`)
        db.pragma('wal_checkpoint(TRUNCATE)')
        copyFileSync(filePath, backup)
      }
    })
    if (migration.applied.length) log.info('[db] migrations applied', migration.applied)
    return { db, migration }
  } catch (err) {
    db.close()
    throw err
  }
}

function isMigrationFailure(err: unknown): boolean {
  return err instanceof Error && err.name === 'MigrationError'
}
