import { reminderSchema } from './schema'
import type { Reminder } from './types'

export { reminderSchema }
export type { Reminder }

/** Android notification channel the reminders post to (created by `reminders.native.ts`). */
export const REMINDER_CHANNEL_ID = 'reminders'
/** Monochrome status-bar icon resource (android/app/src/main/res/drawable/ic_stat_reminder.xml). */
export const REMINDER_SMALL_ICON = 'ic_stat_reminder'
/** Id of the Water reminder, which repeats through the day. */
export const WATER_ID = 3
/** The Water reminder's slots use notification ids 300 to 339 (slot 0 is 300). */
export const WATER_FIRST_NOTIFICATION_ID = 300
const WATER_ID_COUNT = 40
/** Android caps pending alarms per app (about 50), so a day never holds more than this many slots. */
export const MAX_WATER_SLOTS = 24
export const WATER_DEFAULT_FROM = '09:00'
export const WATER_DEFAULT_UNTIL = '21:00'
export const WATER_DEFAULT_EVERY = 90
/** Notification ids owned by reminders (1 to 3, and the whole water range); cancelled and rebuilt as a set. */
export const REMINDER_IDS: readonly number[] = [
  1,
  2,
  3,
  ...Array.from({ length: WATER_ID_COUNT }, (_, i) => WATER_FIRST_NOTIFICATION_ID + i),
]

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 1, label: 'Morning check-in', body: 'How did you sleep?', time: '09:00', enabled: false },
  { id: 2, label: 'Evening log', body: 'Log your mood and habits', time: '21:00', enabled: false },
  {
    id: 3,
    label: 'Water',
    body: 'Time for a glass of water',
    time: WATER_DEFAULT_FROM,
    until: WATER_DEFAULT_UNTIL,
    everyMinutes: WATER_DEFAULT_EVERY,
    enabled: false,
  },
]

export function parseTime(time: string): { hour: number; minute: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null
}

/**
 * Old saved data has a single water time and no window: give it the default 1.5 hour window,
 * keeping the enabled flag and label. Everything else passes through untouched.
 */
export function migrateReminders(reminders: readonly Reminder[]): Reminder[] {
  return reminders.map((r) =>
    r.id === WATER_ID && r.everyMinutes === undefined
      ? {
          ...r,
          time: WATER_DEFAULT_FROM,
          until: r.until ?? WATER_DEFAULT_UNTIL,
          everyMinutes: WATER_DEFAULT_EVERY,
        }
      : r,
  )
}

/** Whether the water window is usable: both times valid and the end not before the start. */
export function waterWindowValid(r: Pick<Reminder, 'time' | 'until'>): boolean {
  const from = parseTime(r.time)
  const to = parseTime(r.until ?? WATER_DEFAULT_UNTIL)
  return !!from && !!to && to.hour * 60 + to.minute >= from.hour * 60 + from.minute
}

/**
 * Times of day the Water reminder fires: `time`, then every `everyMinutes` up to and including
 * `until`, at most MAX_WATER_SLOTS. A window cannot cross midnight: an end before the start (which
 * the settings screen refuses to save) leaves just the start time.
 */
export function waterSlots(
  r: Pick<Reminder, 'time' | 'until' | 'everyMinutes'>,
): { hour: number; minute: number }[] {
  const from = parseTime(r.time)
  if (!from) return []
  const start = from.hour * 60 + from.minute
  const to = parseTime(r.until ?? WATER_DEFAULT_UNTIL)
  const end = to ? Math.max(start, to.hour * 60 + to.minute) : start
  const step = Math.max(30, Math.round(r.everyMinutes ?? WATER_DEFAULT_EVERY))
  const out: { hour: number; minute: number }[] = []
  for (let m = start; m <= end && out.length < MAX_WATER_SLOTS; m += step) {
    out.push({ hour: Math.floor(m / 60), minute: m % 60 })
  }
  return out
}

/** "9:00 AM" style label for an "HH:mm" time; the input unchanged when malformed. */
export function formatClock(time: string): string {
  const t = parseTime(time)
  if (!t) return time
  const h = t.hour % 12 === 0 ? 12 : t.hour % 12
  return `${h}:${String(t.minute).padStart(2, '0')} ${t.hour < 12 ? 'AM' : 'PM'}`
}

/** "hour", "1½ hours", "2 hours", or minutes when not a half-hour multiple. */
export function intervalLabel(minutes: number): string {
  if (minutes === 60) return 'hour'
  if (minutes % 60 === 0) return `${minutes / 60} hours`
  if (minutes % 30 === 0) return `${Math.floor(minutes / 60)}½ hours`
  return `${minutes} minutes`
}

/** The next `count` water times after `now`, as "HH:mm", rolling into tomorrow's first slots. */
export function nextWaterTimes(
  r: Pick<Reminder, 'time' | 'until' | 'everyMinutes'>,
  now: Date,
  count = 3,
): string[] {
  const slots = waterSlots(r)
  if (slots.length === 0) return []
  const nowM = now.getHours() * 60 + now.getMinutes()
  const fmt = (s: { hour: number; minute: number }) =>
    `${String(s.hour).padStart(2, '0')}:${String(s.minute).padStart(2, '0')}`
  const later = slots.filter((s) => s.hour * 60 + s.minute > nowM)
  return [...later, ...slots].slice(0, count).map(fmt)
}

/** One entry of `LocalNotifications.schedule({ notifications })`. */
export interface ReminderNotification {
  id: number
  title: string
  body: string
  channelId: string
  smallIcon: string
  /** Fires every day at this local time. Inexact on purpose (no exact-alarm permission needed). */
  schedule: { on: { hour: number; minute: number }; allowWhileIdle: true }
  /** Where a tap should land. */
  extra: { route: string }
}

/** Enabled reminders as notification payloads. Disabled ones and malformed times are left out. */
export function toSchedule(reminders: readonly Reminder[]): ReminderNotification[] {
  const out: ReminderNotification[] = []
  for (const r of reminders) {
    if (!r.enabled) continue
    if (r.id === WATER_ID) {
      waterSlots(r).forEach((t, i) =>
        out.push({
          id: WATER_FIRST_NOTIFICATION_ID + i,
          title: r.label,
          body: r.body,
          channelId: REMINDER_CHANNEL_ID,
          smallIcon: REMINDER_SMALL_ICON,
          schedule: { on: t, allowWhileIdle: true },
          extra: { route: '/' },
        }),
      )
      continue
    }
    const t = parseTime(r.time)
    if (!t) continue
    out.push({
      id: r.id,
      title: r.label,
      body: r.body,
      channelId: REMINDER_CHANNEL_ID,
      smallIcon: REMINDER_SMALL_ICON,
      schedule: { on: t, allowWhileIdle: true },
      extra: { route: '/' },
    })
  }
  return out
}
