// Ordered list of migrations. SQL is inlined at build time (Vite `?raw`), so nothing is read
// from disk at runtime and the files work inside the packaged asar.
import m001 from './001_init.sql?raw'

export interface Migration {
  version: number
  name: string
  sql: string
}

export const MIGRATIONS: Migration[] = [{ version: 1, name: '001_init', sql: m001 }]
