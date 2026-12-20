// "Leave me alone" (App Flow §13): 1 hour, 2 hours or the rest of today.
import type { Clock } from '../core/clock'
import { nextMidnight } from '../core/workHours'
import type { EventsRepo } from '../db/repos/eventsRepo'
import type { SettingsRepo } from '../db/repos/settingsRepo'

export type SnoozeOption = '1h' | '2h' | 'today'

export class SnoozeService {
  constructor(
    private readonly clock: Clock,
    private readonly settings: SettingsRepo,
    private readonly events: EventsRepo
  ) {}

  snooze(option: SnoozeOption): Date {
    const now = this.clock.now()
    const until =
      option === 'today'
        ? nextMidnight(now)
        : new Date(now.getTime() + (option === '1h' ? 60 : 120) * 60_000)
    this.settings.set('sched.snoozeUntil', until.toISOString())
    this.events.append('snooze', {
      option,
      minutes: Math.round((until.getTime() - now.getTime()) / 60_000)
    })
    return until
  }

  clear(): void {
    this.settings.set('sched.snoozeUntil', null)
  }

  /** Snooze end, or null when not snoozed (expired snoozes count as not snoozed). */
  until(now: Date = this.clock.now()): Date | null {
    const iso = this.settings.get('sched.snoozeUntil')
    if (!iso) return null
    const d = new Date(iso)
    return d.getTime() > now.getTime() ? d : null
  }
}
