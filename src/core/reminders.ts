import { reminderSchema } from './schema'
import type { Reminder } from './types'

export { reminderSchema }
export type { Reminder }

/** Android notification channel the reminders post to (created by `reminders.native.ts`). */
export const REMINDER_CHANNEL_ID = 'reminders'
/** Monochrome status-bar icon resource (android/app/src/main/res/drawable/ic_stat_reminder.xml). */
export const REMINDER_SMALL_ICON = 'ic_stat_reminder'
/** Notification ids owned by reminders; cancelled and rebuilt as a set. */
export const REMINDER_IDS = [1, 2, 3] as const

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 1, label: 'Morning check-in', body: 'How did you sleep?', time: '09:00', enabled: false },
  { id: 2, label: 'Evening log', body: 'Log your mood and habits', time: '21:00', enabled: false },
  { id: 3, label: 'Water', body: 'Time for a glass of water', time: '15:00', enabled: false },
]

export function parseTime(time: string): { hour: number; minute: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null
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
