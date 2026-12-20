import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, existsSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { openDatabase, openMemoryDatabase } from '../src/main/db/connection'
import { getUserVersion, runMigrations } from '../src/main/db/migrate'
import { SettingsRepo } from '../src/main/db/repos/settingsRepo'
import { EventsRepo } from '../src/main/db/repos/eventsRepo'
import { FakeClock } from '../src/main/core/clock'
import { SETTINGS_DEFAULTS } from '../src/shared/schemas'

const TABLES = [
  'checkins',
  'events',
  'memories',
  'projects',
  'save_points',
  'sessions',
  'settings',
  'summaries',
  'tasks'
]

const tableNames = (db: Database.Database): string[] =>
  (
    db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as {
      name: string
    }[]
  ).map((r) => r.name)

describe('migrations', () => {
  it('creates every table and sets user_version = 1', () => {
    const db = openMemoryDatabase()
    expect(getUserVersion(db)).toBe(1)
    expect(tableNames(db)).toEqual(TABLES)
  })

  it('seeds the Unsorted project', () => {
    const db = openMemoryDatabase()
    const rows = db.prepare('SELECT name, color FROM projects').all()
    expect(rows).toEqual([{ name: 'Unsorted', color: '#9AA0B4' }])
  })

  it('is idempotent when run twice', () => {
    const db = openMemoryDatabase()
    const res = runMigrations(db)
    expect(res.applied).toEqual([])
    expect(getUserVersion(db)).toBe(1)
  })

  it('rolls back a failing migration and keeps the previous version', () => {
    const db = openMemoryDatabase()
    const bad = {
      version: 2,
      name: '002_bad',
      sql: 'CREATE TABLE ok_table(id INTEGER); SELECT * FROM nope;'
    }
    expect(() => runMigrations(db, { migrations: [bad] })).toThrow(/002_bad/)
    expect(getUserVersion(db)).toBe(1)
    expect(tableNames(db)).not.toContain('ok_table')
  })

  it('enforces CHECK constraints from the schema', () => {
    const db = openMemoryDatabase()
    expect(() =>
      db
        .prepare(
          "INSERT INTO checkins (type, prompt, outcome, day, created_at) VALUES ('nope','x','answered','2026-12-21','t')"
        )
        .run()
    ).toThrow()
  })
})

describe('openDatabase (file)', () => {
  let dir: string
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

  it('creates kokoro.db with WAL and foreign keys on', () => {
    dir = mkdtempSync(path.join(tmpdir(), 'kokoro-'))
    const file = path.join(dir, 'kokoro.db')
    const { db, migration } = openDatabase(file)
    expect(existsSync(file)).toBe(true)
    expect(migration.to).toBe(1)
    expect(db.pragma('journal_mode', { simple: true })).toBe('wal')
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
    db.close()
  })

  it('moves a corrupt file aside and starts fresh', () => {
    dir = mkdtempSync(path.join(tmpdir(), 'kokoro-'))
    const file = path.join(dir, 'kokoro.db')
    writeFileSync(file, 'this is definitely not a sqlite database'.repeat(200))
    const { db, recoveredFrom } = openDatabase(file)
    expect(recoveredFrom).toMatch(/kokoro\.db\.corrupt-/)
    expect(getUserVersion(db)).toBe(1)
    expect(readdirSync(dir).some((f) => f.includes('.corrupt-'))).toBe(true)
    db.close()
  })
})

describe('SettingsRepo', () => {
  it('returns defaults when nothing is stored', () => {
    const repo = new SettingsRepo(openMemoryDatabase())
    expect(repo.getAll()).toEqual(SETTINGS_DEFAULTS)
    expect(repo.get('mode')).toBe('balanced')
  })

  it('persists valid values as JSON', () => {
    const db = openMemoryDatabase()
    const repo = new SettingsRepo(db)
    repo.set('workHours', { start: '10:00', end: '19:00' })
    expect(repo.get('workHours')).toEqual({ start: '10:00', end: '19:00' })
    const raw = db.prepare("SELECT value FROM settings WHERE key='workHours'").get() as {
      value: string
    }
    expect(JSON.parse(raw.value)).toEqual({ start: '10:00', end: '19:00' })
  })

  it('rejects invalid values', () => {
    const repo = new SettingsRepo(openMemoryDatabase())
    expect(() => repo.set('mode', 'turbo')).toThrow()
    expect(() => repo.set('wrapup.time', '25:99')).toThrow()
    expect(repo.get('mode')).toBe('balanced')
  })

  it('falls back to the default when a stored row is corrupt', () => {
    const db = openMemoryDatabase()
    db.prepare("INSERT INTO settings (key, value) VALUES ('mode', '{not json')").run()
    expect(new SettingsRepo(db).get('mode')).toBe('balanced')
  })
})

describe('EventsRepo', () => {
  it('appends events with JSON meta and a UTC timestamp from the clock', () => {
    const clock = new FakeClock('2026-12-21T09:00:00.000Z')
    const repo = new EventsRepo(openMemoryDatabase(), clock)
    repo.append('app_start', { version: '0.0.1' })
    const rows = repo.listByKindSince('app_start', '2026-12-21T00:00:00.000Z')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'app_start',
      meta: { version: '0.0.1' },
      createdAt: '2026-12-21T09:00:00.000Z'
    })
  })
})
