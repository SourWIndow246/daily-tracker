import type { Reminder } from './types'

// The Android app does the reminding. What is here keeps stored settings and old backups loading.

/** Id of the Water reminder, which repeats through the day. */
const WATER_ID = 3
const WATER_FROM = '09:00'
const WATER_UNTIL = '21:00'
const WATER_EVERY = 90

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 1, label: 'Morning check-in', body: 'How did you sleep?', time: '09:00', enabled: false },
  { id: 2, label: 'Evening log', body: 'Log your mood and habits', time: '21:00', enabled: false },
  {
    id: WATER_ID,
    label: 'Water',
    body: 'Time for a glass of water',
    time: WATER_FROM,
    until: WATER_UNTIL,
    everyMinutes: WATER_EVERY,
    enabled: false,
  },
]

/**
 * Old saved data has a single water time and no window: give it the default 1.5 hour window,
 * keeping the enabled flag and label. Everything else passes through untouched.
 */
export function migrateReminders(reminders: readonly Reminder[]): Reminder[] {
  return reminders.map((r) =>
    r.id === WATER_ID && r.everyMinutes === undefined
      ? { ...r, time: WATER_FROM, until: r.until ?? WATER_UNTIL, everyMinutes: WATER_EVERY }
      : r,
  )
}
