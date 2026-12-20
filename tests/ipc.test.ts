// Acceptance: "One sample IPC call (settings:get) round-trips with zod validation."
// Exercises the same router main registers with ipcMain, minus Electron.
import { describe, expect, it, vi } from 'vitest'
import { openMemoryDatabase } from '../src/main/db/connection'
import { SettingsRepo } from '../src/main/db/repos/settingsRepo'
import { EventBus } from '../src/main/core/eventBus'
import { createRoutes, dispatch, IpcValidationError } from '../src/main/ipc/router'
import { INVOKE_CHANNELS } from '../src/shared/ipc-contract'
import { SETTINGS_DEFAULTS } from '../src/shared/schemas'

function setup() {
  const settings = new SettingsRepo(openMemoryDatabase())
  const bus = new EventBus()
  const routes = createRoutes({
    settings,
    bus,
    appInfo: () => ({
      version: 'test',
      electron: 'test',
      dbPath: ':memory:',
      userVersion: 1,
      tables: [],
      isDev: true
    }),
    quit: vi.fn()
  })
  return { routes, bus, settings }
}

describe('IPC router', () => {
  it('has a route for every channel in the contract', () => {
    const { routes } = setup()
    expect(Object.keys(routes).sort()).toEqual([...INVOKE_CHANNELS].sort())
  })

  it('settings:get with no payload returns all settings with defaults', async () => {
    const { routes } = setup()
    expect(await dispatch(routes, 'settings:get', undefined)).toEqual(SETTINGS_DEFAULTS)
  })

  it('settings:get with a key returns just that key', async () => {
    const { routes } = setup()
    expect(await dispatch(routes, 'settings:get', { key: 'mode' })).toEqual({ mode: 'balanced' })
  })

  it('settings:set then settings:get round-trips and emits settings.changed', async () => {
    const { routes, bus } = setup()
    const changed = vi.fn()
    bus.on('settings.changed', changed)
    await dispatch(routes, 'settings:set', { key: 'mode', value: 'coach' })
    expect(await dispatch(routes, 'settings:get', { key: 'mode' })).toEqual({ mode: 'coach' })
    expect(changed).toHaveBeenCalledWith({ key: 'mode', value: 'coach' })
  })

  it.each([
    ['unknown key', 'settings:get', { key: 'nope' }],
    ['extra fields', 'settings:get', { key: 'mode', hack: true }],
    ['wrong value type', 'settings:set', { key: 'mode', value: 'turbo' }],
    ['bad time format', 'settings:set', { key: 'wrapup.time', value: '6pm' }],
    ['missing key', 'settings:set', { value: 1 }],
    ['payload on empty channel', 'app:info', { x: 1 }]
  ] as const)('rejects %s', async (_label, channel, payload) => {
    const { routes } = setup()
    await expect(dispatch(routes, channel, payload)).rejects.toBeInstanceOf(IpcValidationError)
  })

  it('does not write anything when validation fails', async () => {
    const { routes, settings } = setup()
    await expect(
      dispatch(routes, 'settings:set', { key: 'avatar.scale', value: 7 })
    ).rejects.toThrow()
    expect(settings.get('avatar.scale')).toBe(3)
  })
})
