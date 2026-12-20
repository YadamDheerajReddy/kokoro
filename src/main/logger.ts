// electron-log setup (TRD §10): file in the user data folder, rotate at 1 MB, keep 3 files.
// Never log answers, titles or memories — only event kinds and errors.
import log from 'electron-log/main'
import { existsSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'

const KEEP_FILES = 3

export function setupLogging(): typeof log {
  log.transports.file.level = 'info'
  log.transports.file.maxSize = 1024 * 1024
  log.transports.file.archiveLogFn = (file) => {
    const current = file.toString()
    const info = path.parse(current)
    const rotated = (n: number): string => path.join(info.dir, `${info.name}.${n}${info.ext}`)
    try {
      // main.log -> main.1.log -> main.2.log ; oldest dropped. 1 live + 2 archives = 3 files.
      const oldest = rotated(KEEP_FILES - 1)
      if (existsSync(oldest)) rmSync(oldest)
      for (let n = KEEP_FILES - 2; n >= 1; n--) {
        if (existsSync(rotated(n))) renameSync(rotated(n), rotated(n + 1))
      }
      renameSync(current, rotated(1))
    } catch (err) {
      console.warn('Could not rotate log', err)
    }
  }
  log.transports.console.level = process.env.NODE_ENV === 'production' ? false : 'debug'
  return log
}

export { log }
