// Work-hour and mood-slot maths (PRD §3.1, TRD §5.2). Pure functions on local time.

export interface WorkHours {
  start: string // HH:MM
  end: string // HH:MM
}

export function minutesOf(hhmm: string): number {
  const [h = '0', m = '0'] = hhmm.split(':')
  return Number(h) * 60 + Number(m)
}

const minuteOfDay = (d: Date): number => d.getHours() * 60 + d.getMinutes()

/**
 * True when `now` is inside work hours on a work day. `end` is exclusive. Hours that cross
 * midnight (e.g. 22:00–06:00) count the after-midnight part as belonging to the previous day.
 */
export function inWorkHours(now: Date, workDays: number[], hours: WorkHours): boolean {
  const start = minutesOf(hours.start)
  const end = minutesOf(hours.end)
  const t = minuteOfDay(now)
  if (start === end) return workDays.includes(now.getDay()) // 24 h
  if (start < end) return workDays.includes(now.getDay()) && t >= start && t < end
  if (t >= start) return workDays.includes(now.getDay())
  if (t < end) return workDays.includes((now.getDay() + 6) % 7)
  return false
}

/** Default mood windows for a 09:30 start; they shift with the user's work start (TRD §5.2). */
const MOOD_WINDOWS = [
  { start: '11:00', end: '12:30' },
  { start: '15:00', end: '16:30' },
  { start: '18:00', end: '19:30' }
]
const DEFAULT_WORK_START = minutesOf('09:30')

export interface MoodSlot {
  index: number
  start: Date
  end: Date
  /** The random-but-stable minute in this window when the mood check becomes due. */
  dueAt: Date
}

/** Mood slots for the local day of `day`, shifted by (workStart − 09:30). */
export function moodSlots(day: Date, workStart: string): MoodSlot[] {
  const shift = minutesOf(workStart) - DEFAULT_WORK_START
  const dayKey = `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`
  return MOOD_WINDOWS.map((w, index) => {
    const startMin = minutesOf(w.start) + shift
    const endMin = minutesOf(w.end) + shift
    const start = atMinute(day, startMin)
    const end = atMinute(day, endMin)
    const span = Math.max(1, endMin - startMin - 10) // leave 10 min before the window closes
    const dueAt = atMinute(day, startMin + (hash(`${dayKey}#${index}`) % span))
    return { index, start, end, dueAt }
  })
}

function atMinute(day: Date, minute: number): Date {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0)
  d.setMinutes(minute)
  return d
}

/** Small stable string hash (FNV-1a) so the "random minute" survives restarts. */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Next local midnight after `now` (end of "Rest of today"). */
export function nextMidnight(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0)
}
