/**
 * Android glue for daily reminders. Only imported dynamically (and only inside the app), so the
 * Capacitor plugin never reaches the web bundle. Pure payload building lives in `reminders.ts`.
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import { REMINDER_CHANNEL_ID, REMINDER_IDS, toSchedule } from './reminders'
import type { Reminder } from './types'

/** Ask for notification permission (Android 13+ shows a system dialog). True when allowed. */
export async function requestReminderPermission(): Promise<boolean> {
  const current = await LocalNotifications.checkPermissions()
  if (current.display === 'granted') return true
  // After "Don't allow" Android answers `denied` at once without showing the dialog again.
  return (await LocalNotifications.requestPermissions()).display === 'granted'
}

/**
 * Make the OS schedule match `reminders`: cancel ids 1 to 3, then schedule the enabled ones.
 * Without permission nothing is scheduled. Safe to call at every start and after every change.
 */
export async function syncReminders(reminders: readonly Reminder[]): Promise<void> {
  await LocalNotifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: 'Daily reminders',
    description: 'Your check-in, evening log and water reminders',
    importance: 3, // default: makes a sound, no heads-up interruption
    visibility: 1,
  })
  await LocalNotifications.cancel({ notifications: REMINDER_IDS.map((id) => ({ id })) })
  const notifications = toSchedule(reminders)
  if (notifications.length === 0) return
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  await LocalNotifications.schedule({ notifications })
}
