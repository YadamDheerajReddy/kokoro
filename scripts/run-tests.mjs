// Runs Vitest inside Electron's bundled Node (ELECTRON_RUN_AS_NODE=1) so that
// better-sqlite3 — rebuilt for Electron's ABI — loads in tests exactly as in the app.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const electronPath = require('electron') // resolves to the Electron executable path
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const vitestCli = join(root, 'node_modules', 'vitest', 'vitest.mjs')

const child = spawn(electronPath, [vitestCli, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
})
child.on('exit', (code) => process.exit(code ?? 1))
