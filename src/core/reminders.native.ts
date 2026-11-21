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
 * Make the OS schedule match `reminders`: cancel every reminder id (1 to 3 and the water range 300 to 339), then schedule the enabled ones.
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
  // Ask for exact alarms only when the user has allowed them. Otherwise the plugin would open the
  // "Alarms & reminders" screen on every sync; instead it schedules inexact (a few minutes' slack).
  const exact = await exactAlarmsAllowed()
  await LocalNotifications.schedule({
    notifications: notifications.map((n) => ({ ...n, isExactNotification: exact })),
  })
}

/** Whether Android lets the app fire reminders on the exact minute (always true below Android 12). */
export async function exactAlarmsAllowed(): Promise<boolean> {
  try {
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'
  } catch {
    return false
  }
}

/** Open the system "Alarms & reminders" screen for this app. Resolves with the setting afterwards. */
export async function allowExactAlarms(): Promise<boolean> {
  try {
    return (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted'
  } catch {
    return false
  }
}
