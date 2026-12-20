// Key/value settings stored as JSON (Backend Schema §4). Missing or invalid values fall back
// to defaults, so a bad row can never crash the app.
import type { DB } from '../connection'
import { SETTINGS_DEFAULTS, settingsSchemas, type SettingKey, type Settings } from '@shared/schemas'

export class SettingsRepo {
  private readonly selectAll
  private readonly selectOne
  private readonly upsert

  constructor(private readonly db: DB) {
    this.selectAll = db.prepare<[], { key: string; value: string }>(
      'SELECT key, value FROM settings'
    )
    this.selectOne = db.prepare<[string], { value: string }>(
      'SELECT value FROM settings WHERE key = ?'
    )
    this.upsert = db.prepare<[string, string]>(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
  }

  get<K extends SettingKey>(key: K): Settings[K] {
    const row = this.selectOne.get(key)
    return row ? parseValue(key, row.value) : SETTINGS_DEFAULTS[key]
  }

  getAll(): Settings {
    const result: Settings = structuredClone(SETTINGS_DEFAULTS)
    for (const row of this.selectAll.all()) {
      if (row.key in settingsSchemas) {
        const key = row.key as SettingKey
        ;(result as Record<SettingKey, unknown>)[key] = parseValue(key, row.value)
      }
    }
    return result
  }

  /** Validates against the key's zod schema; throws on invalid values. */
  set<K extends SettingKey>(key: K, value: Settings[K] | unknown): Settings[K] {
    const parsed = settingsSchemas[key].parse(value) as Settings[K]
    this.upsert.run(key, JSON.stringify(parsed))
    return parsed
  }
}

function parseValue<K extends SettingKey>(key: K, raw: string): Settings[K] {
  try {
    const res = settingsSchemas[key].safeParse(JSON.parse(raw))
    if (res.success) return res.data as Settings[K]
  } catch {
    // fall through to default
  }
  return SETTINGS_DEFAULTS[key]
}
