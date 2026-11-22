/**
 * Android glue for daily reminders. Only imported dynamically (and only inside the app), so the
 * Capacitor plugin never reaches the web bundle. Pure payload building lives in `reminders.ts`.
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import { REMINDER_CHANNEL_ID, REMINDER_IDS } from './reminders'
import { loadPlanInputs } from './reminders.load'
import {
  PLANNED_ID_LIST,
  isPlannedId,
  planReminders,
  toNotifications,
  type ReminderPlan,
} from './reminders.plan'

/** Ask for notification permission (Android 13+ shows a system dialog). True when allowed. */
export async function requestReminderPermission(): Promise<boolean> {
  const current = await LocalNotifications.checkPermissions()
  if (current.display === 'granted') return true
  // After "Don't allow" Android answers `denied` at once without showing the dialog again.
  return (await LocalNotifications.requestPermissions()).display === 'granted'
}

/** Ids of reminders the OS holds that this app owns: the planned ones, plus the old repeating ones. */
async function ownedPendingIds(): Promise<number[]> {
  try {
    const { notifications } = await LocalNotifications.getPending()
    return [...new Set([...notifications.map((n) => n.id).filter(isPlannedId), ...REMINDER_IDS])]
  } catch {
    return [...PLANNED_ID_LIST, ...REMINDER_IDS]
  }
}

// One sync at a time: a cancel from one run must never land between another run's cancel and schedule.
let queue: Promise<unknown> = Promise.resolve()

/**
 * Make the OS schedule match the data: read it, plan the rolling window (see `reminders.plan.ts`),
 * cancel exactly the ids this app owns, then schedule the plan. Without permission nothing is
 * scheduled. Safe to call at every start, resume, date change and data change. Resolves with the plan.
 */
export function syncReminders(): Promise<ReminderPlan> {
  const run = queue.then(() => doSync())
  queue = run.catch(() => {})
  return run
}

async function doSync(): Promise<ReminderPlan> {
  await LocalNotifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: 'Daily reminders',
    description: 'Your habits, medicine, check-in, evening log and water reminders',
    importance: 3, // default: makes a sound, no heads-up interruption
    visibility: 1,
  })
  const plan = planReminders(await loadPlanInputs())
  await LocalNotifications.cancel({
    notifications: (await ownedPendingIds()).map((id) => ({ id })),
  })
  const notifications = toNotifications(plan)
  if (notifications.length === 0) return plan
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return plan
  // Ask for exact alarms only when the user has allowed them. Otherwise the plugin would open the
  // "Alarms & reminders" screen on every sync; instead it schedules inexact (a few minutes' slack).
  const exact = await exactAlarmsAllowed()
  await LocalNotifications.schedule({
    notifications: notifications.map((n) => ({ ...n, isExactNotification: exact })),
  })
  return plan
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
