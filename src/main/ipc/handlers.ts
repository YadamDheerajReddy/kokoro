// The one place that registers every IPC channel with Electron (TRD §3).
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { INVOKE_CHANNELS } from '@shared/ipc-contract'
import { createRoutes, dispatch, type RouterDeps } from './router'
import { log } from '../logger'

export function registerIpcHandlers(
  deps: RouterDeps,
  isTrustedSender: (e: IpcMainInvokeEvent) => boolean
): void {
  const routes = createRoutes(deps)
  for (const channel of INVOKE_CHANNELS) {
    ipcMain.handle(channel, async (event, payload: unknown) => {
      if (!isTrustedSender(event)) {
        log.warn(`[ipc] rejected ${channel} from untrusted sender`)
        throw new Error('Untrusted sender')
      }
      try {
        return await dispatch(routes, channel, payload)
      } catch (err) {
        // Log the channel and error type only — never payload contents (TRD §10).
        log.warn(`[ipc] ${channel} failed: ${err instanceof Error ? err.name : 'Error'}`)
        throw err
      }
    })
  }
}
