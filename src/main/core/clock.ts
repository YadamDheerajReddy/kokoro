// Injectable clock (TRD §11). Every service takes a Clock instead of calling `new Date()`,
// so tests can use FakeClock and dev builds can "time travel".

export interface Clock {
  now(): Date
}

export const systemClock: Clock = {
  now: () => new Date()
}

/** Real time plus an adjustable offset — used by the dev "Time travel +30 min" menu. */
export class OffsetClock implements Clock {
  private offsetMs = 0
  constructor(private readonly base: Clock = systemClock) {}

  now(): Date {
    return new Date(this.base.now().getTime() + this.offsetMs)
  }

  advance(ms: number): void {
    this.offsetMs += ms
  }

  reset(): void {
    this.offsetMs = 0
  }

  get offset(): number {
    return this.offsetMs
  }
}

/** Fully controlled clock for tests. */
export class FakeClock implements Clock {
  private current: number

  constructor(start: Date | string | number = '2026-12-21T09:00:00') {
    this.current = new Date(start).getTime()
  }

  now(): Date {
    return new Date(this.current)
  }

  set(time: Date | string | number): void {
    this.current = new Date(time).getTime()
  }

  advance(ms: number): void {
    this.current += ms
  }

  advanceMinutes(min: number): void {
    this.advance(min * 60_000)
  }
}

/** Local day string YYYY-MM-DD (Backend Schema §1: "local day" columns). */
export function localDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** UTC ISO-8601 timestamp (Backend Schema §1: all timestamps). */
export function isoNow(clock: Clock): string {
  return clock.now().toISOString()
}
