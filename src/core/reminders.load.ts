/**
 * Reads what the reminder planner needs from the local database and settings. Web-safe (no
 * Capacitor), so the Reminders screen can preview the plan the phone is holding.
 */
import { liveQuery, type Subscription } from 'dexie'
import { addDays, todayKey } from './dates'
import { db } from './db'
import type {
  PlanHabit,
  PlanHabitLog,
  PlanInputs,
  PlanMedLog,
  PlanMedication,
  PlanPause,
} from './reminders.inputs'
import { getSettings } from './settings'
import type { DateKey } from './types'

/** The database part of the plan inputs (everything except settings and the clock). */
export type PlanData = Pick<
  PlanInputs,
  | 'habits'
  | 'habitLogs'
  | 'medications'
  | 'medLogs'
  | 'pauses'
  | 'moodDates'
  | 'sleepDates'
  | 'waterGlasses'
>

/** Logs older than this many days cannot change today's or the next days' reminders (week of a weekly habit at most). */
const LOOKBACK_DAYS = 8

interface Row {
  deletedAt: number | null
  date?: DateKey
}

/** Live rows of a table; empty when the table does not exist (older database layout). */
async function live<T extends Row>(table: string, since?: DateKey): Promise<T[]> {
  if (!db.tables.some((t) => t.name === table)) return []
  const rows = (await db.table(table).toArray()) as T[]
  return rows.filter((r) => r.deletedAt === null && (!since || (r.date ?? '') >= since))
}

export async function readPlanData(): Promise<PlanData> {
  const since = addDays(todayKey(), -LOOKBACK_DAYS)
  const [habits, habitLogs, medications, medLogs, pauses, moods, sleeps, waters] =
    await Promise.all([
      live<Row & PlanHabit>('habits'),
      live<Row & PlanHabitLog>('habitLogs', since),
      live<Row & PlanMedication>('medications'),
      live<Row & PlanMedLog>('medLogs', since),
      live<Row & PlanPause>('pauses'),
      live<Row & { date: DateKey }>('moodLogs', since),
      live<Row & { date: DateKey }>('sleepLogs', since),
      live<Row & { date: DateKey; glasses: number }>('waterLogs', since),
    ])
  const waterGlasses: Record<DateKey, number> = {}
  for (const w of waters) waterGlasses[w.date] = Math.max(waterGlasses[w.date] ?? 0, w.glasses)
  return {
    habits,
    habitLogs,
    medications,
    medLogs,
    pauses,
    moodDates: moods.map((m) => m.date),
    sleepDates: sleeps.map((s) => s.date),
    waterGlasses,
  }
}

/** Everything the planner needs, read now. */
export async function loadPlanInputs(now: Date = new Date()): Promise<PlanInputs> {
  const [data, s] = await Promise.all([readPlanData(), getSettings()])
  return {
    ...data,
    now,
    reminders: s.reminders,
    medicineReminders: s.medicineReminders,
    skipIfLogged: s.skipIfLogged,
    waterGoal: s.waterGoal,
    weekStartsOn: s.weekStartsOn,
  }
}

/**
 * Calls `onChange` (after a quiet `debounceMs`) whenever data the reminders depend on changes,
 * including the device settings. The initial read is not reported. Returns the unsubscribe.
 */
export function watchPlanData(onChange: () => void, debounceMs = 1000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let first = true
  const sub: Subscription = liveQuery(async () => {
    await Promise.all([readPlanData(), db.meta.get('settings')])
    return Date.now()
  }).subscribe({
    next: () => {
      if (first) {
        first = false
        return
      }
      clearTimeout(timer)
      timer = setTimeout(onChange, debounceMs)
    },
    error: () => {},
  })
  return () => {
    clearTimeout(timer)
    sub.unsubscribe()
  }
}

/** Calls `onRollover` just after each local midnight while the app is running. Returns the cancel. */
export function watchDateChange(
  onRollover: () => void,
  now: () => Date = () => new Date(),
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = () => {
    const n = now()
    const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 2)
    timer = setTimeout(
      () => {
        onRollover()
        arm()
      },
      Math.max(1000, next.getTime() - n.getTime()),
    )
  }
  arm()
  return () => clearTimeout(timer)
}
