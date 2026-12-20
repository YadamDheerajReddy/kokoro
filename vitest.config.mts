import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@shared': resolve(__dirname, 'src/shared') } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // better-sqlite3 is compiled for Electron's ABI, so tests run inside Electron-as-Node
    // (see scripts/run-tests.mjs). Forks keep native modules isolated per file.
    pool: 'forks'
  }
})
