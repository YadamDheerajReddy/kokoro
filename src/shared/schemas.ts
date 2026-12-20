// zod schemas shared by main (validation) and renderer (forms).
// Settings keys and defaults follow Backend Schema §4.
import { z } from 'zod'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM')
const isoString = z.iso.datetime()
const localDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
export const outcomeSchema = z.enum(['answered', 'dismissed', 'ignored'])

export const settingsSchemas = {
  'onboarding.done': z.boolean(),
  mode: z.enum(['chill', 'balanced', 'coach']),
  workDays: z.array(z.number().int().min(0).max(6)).max(7),
  workHours: z.object({ start: hhmm, end: hhmm }),
  'wrapup.time': hhmm,
  'lateNight.after': hhmm,
  'avatar.position': z
    .object({ x: z.number().int(), y: z.number().int(), displayId: z.number() })
    .nullable(),
  'avatar.scale': z.union([z.literal(2), z.literal(3), z.literal(4)]),
  'ui.reducedMotion': z.enum(['system', 'on', 'off']),
  'ui.sound': z.boolean(),
  startAtLogin: z.boolean(),
  hotkeys: z.object({
    focus: z.string(),
    savePoint: z.string(),
    quickCheckin: z.string(),
    snooze: z.string()
  }),
  'focus.defaultMin': z.union([z.literal(25), z.literal(50), z.literal(90)]),
  'focus.distractions': z.array(
    z.object({ type: z.enum(['app', 'title']), match: z.string().min(1) })
  ),
  'focus.callApps': z.array(z.string()),
  'ai.enabled': z.boolean(),
  'ai.model': z.string().min(1),
  'privacy.paused': z.boolean(),
  'sched.nextPulseAt': isoString.nullable(),
  'sched.moodSlotsDone': z.object({ day: localDay, slots: z.array(z.number().int()) }).nullable(),
  'sched.snoozeUntil': isoString.nullable(),
  backoff: z
    .object({
      day: localDay,
      active: z.boolean(),
      recent: z.array(outcomeSchema).max(10),
      /** Outcomes recorded since back-off switched on (see core/backoff.ts). */
      sinceOn: z.number().int().min(0).default(0)
    })
    .nullable()
} as const

export type SettingKey = keyof typeof settingsSchemas
export type Settings = { [K in SettingKey]: z.infer<(typeof settingsSchemas)[K]> }

export const SETTINGS_DEFAULTS: Settings = {
  'onboarding.done': false,
  mode: 'balanced',
  workDays: [1, 2, 3, 4, 5],
  workHours: { start: '09:30', end: '18:30' },
  'wrapup.time': '18:30',
  'lateNight.after': '23:00',
  'avatar.position': null,
  'avatar.scale': 3,
  'ui.reducedMotion': 'system',
  'ui.sound': false,
  startAtLogin: true,
  hotkeys: {
    focus: 'CommandOrControl+Alt+F',
    savePoint: 'CommandOrControl+Alt+S',
    quickCheckin: 'CommandOrControl+Alt+K',
    snooze: 'CommandOrControl+Alt+L'
  },
  'focus.defaultMin': 25,
  'focus.distractions': [
    { type: 'title', match: 'youtube' },
    { type: 'title', match: 'instagram' },
    { type: 'app', match: 'steam.exe' }
  ],
  'focus.callApps': ['Teams', 'Zoom'],
  'ai.enabled': true,
  'ai.model': 'llama3.2:3b',
  'privacy.paused': false,
  'sched.nextPulseAt': null,
  'sched.moodSlotsDone': null,
  'sched.snoozeUntil': null,
  backoff: null
}

export const settingKeySchema = z.enum(
  Object.keys(settingsSchemas) as [SettingKey, ...SettingKey[]]
)

// ---- IPC request schemas (validated in main, TRD §8) ----

export const settingsGetReq = z.object({ key: settingKeySchema.optional() }).strict().optional()

export const settingsSetReq = z
  .object({ key: settingKeySchema, value: z.unknown() })
  .strict()
  .superRefine((v, ctx) => {
    const res = settingsSchemas[v.key].safeParse(v.value)
    if (!res.success) {
      for (const issue of res.error.issues) {
        ctx.addIssue({ code: 'custom', message: issue.message, path: ['value', ...issue.path] })
      }
    }
  })

export const emptyReq = z.undefined()

export const avatarInteractiveReq = z.object({ interactive: z.boolean() }).strict()

const delta = z.number().finite().min(-10_000).max(10_000)
export const avatarDragReq = z.object({ dx: delta, dy: delta }).strict()

export const bubbleSizeReq = z.object({ height: z.number().finite().min(0).max(2000) }).strict()

export const bubbleRespondReq = z
  .object({
    id: z.string().min(1).max(100),
    action: z.enum(['reply', 'dismiss', 'timeout']),
    value: z.string().max(500).optional(),
    typed: z.boolean().optional()
  })
  .strict()
