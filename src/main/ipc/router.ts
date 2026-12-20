// Pure IPC router: every channel = zod request schema + handler (TRD §8: every handler
// validates its payload). Kept free of Electron imports so it is unit-testable.
import { z } from 'zod'
import type { InvokeChannel, InvokeReq, InvokeRes } from '@shared/ipc-contract'
import {
  avatarDragReq,
  avatarInteractiveReq,
  emptyReq,
  settingsGetReq,
  settingsSetReq,
  type SettingKey
} from '@shared/schemas'
import type { SettingsRepo } from '../db/repos/settingsRepo'
import type { EventBus } from '../core/eventBus'
import type { AppInfo, AvatarStatePayload } from '@shared/types'

/** What the avatar window can ask main to do (implemented by AvatarController). */
export interface AvatarActions {
  setInteractive(interactive: boolean): void
  dragBy(dx: number, dy: number): void
  dragEnd(): void
  click(): void
  contextMenu(): void
  getState(): AvatarStatePayload
}

export interface RouterDeps {
  settings: SettingsRepo
  bus: EventBus
  avatar: AvatarActions
  hidePanel: () => void
  appInfo: () => AppInfo
  quit: () => void
}

type Route<C extends InvokeChannel> = {
  schema: z.ZodType
  handler: (req: InvokeReq<C>) => InvokeRes<C> | Promise<InvokeRes<C>>
}
export type Routes = { [C in InvokeChannel]: Route<C> }

export class IpcValidationError extends Error {
  constructor(channel: string, issues: string) {
    super(`Invalid payload for ${channel}: ${issues}`)
    this.name = 'IpcValidationError'
  }
}

export function createRoutes(deps: RouterDeps): Routes {
  const { avatar } = deps
  return {
    'avatar:setInteractive': {
      schema: avatarInteractiveReq,
      handler: (req) => avatar.setInteractive(req.interactive)
    },
    'avatar:drag': { schema: avatarDragReq, handler: (req) => avatar.dragBy(req.dx, req.dy) },
    'avatar:dragEnd': { schema: emptyReq, handler: () => avatar.dragEnd() },
    'avatar:click': { schema: emptyReq, handler: () => avatar.click() },
    'avatar:contextMenu': { schema: emptyReq, handler: () => avatar.contextMenu() },
    'avatar:getState': { schema: emptyReq, handler: () => avatar.getState() },
    'panel:hide': { schema: emptyReq, handler: () => deps.hidePanel() },
    'settings:get': {
      schema: settingsGetReq,
      handler: (req) => {
        if (req?.key) return { [req.key]: deps.settings.get(req.key) }
        return deps.settings.getAll()
      }
    },
    'settings:set': {
      schema: settingsSetReq,
      handler: (req) => {
        const value = deps.settings.set(req.key as SettingKey, req.value)
        deps.bus.emit('settings.changed', { key: req.key, value })
      }
    },
    'app:info': { schema: emptyReq, handler: () => deps.appInfo() },
    'app:quit': { schema: emptyReq, handler: () => deps.quit() }
  }
}

/** Validates the payload, then calls the handler. Throws IpcValidationError on bad input. */
export async function dispatch<C extends InvokeChannel>(
  routes: Routes,
  channel: C,
  payload: unknown
): Promise<InvokeRes<C>> {
  const route = routes[channel] as Route<C> | undefined
  if (!route) throw new Error(`Unknown IPC channel: ${channel}`)
  const parsed = route.schema.safeParse(payload)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('; ')
    throw new IpcValidationError(channel, issues)
  }
  return route.handler(parsed.data as InvokeReq<C>)
}
