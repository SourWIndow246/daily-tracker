/**
 * Plain input shapes for the reminder planner (`reminders.plan.ts`). They mirror the rows the
 * planner reads (habits, habit logs, medicines, dose logs, pauses, and the day's mood, sleep and
 * water) and carry only the fields it needs, so the planner stays a pure function that tests can
 * feed with literals. `reminders.load.ts` fills them from the local database.
 */
import type { DateKey, Reminder } from './types'

export interface PlanHabit {
  id: string
  name: string
  archived: boolean
  order: number
  /** ms epoch; a habit is never due before the day it was made. */
  createdAt: number
  schedule: { kind: 'daily' } | { kind: 'weekly'; timesPerWeek: number }
  /** "HH:mm" local time of this habit's own reminder. */
  reminderTime?: string
  /** Weekdays (0 = Sunday ... 6 = Saturday) the habit rests on: no reminder. */
  restDays?: number[]
}

export interface PlanHabitLog {
  habitId: string
  date: DateKey
  done: boolean
  /** Consciously skipped for the day: counts as logged. */
  skipped?: boolean
}

export interface PlanMedication {
  id: string
  name: string
  dose?: string
  /** One "HH:mm" per dose of the day; a dose's slot is its index here. */
  times: string[]
  archived: boolean
  order: number
}

export interface PlanMedLog {
  medicationId: string
  date: DateKey
  slot: number
  taken: boolean
}

/** A break (ill, travelling) from `from` to `until` inclusive; null `until` = still paused. */
export interface PlanPause {
  from: DateKey
  until: DateKey | null
}

export interface PlanInputs {
  /** "Now" as the planner sees it; only later times are planned. */
  now: Date
  reminders: readonly Reminder[]
  /** Master switch for dose reminders (device setting). */
  medicineReminders: boolean
  /** Leave out reminders for things already logged (device setting). */
  skipIfLogged: boolean
  waterGoal: number
  weekStartsOn: 0 | 1
  habits: readonly PlanHabit[]
  habitLogs: readonly PlanHabitLog[]
  medications: readonly PlanMedication[]
  medLogs: readonly PlanMedLog[]
  pauses: readonly PlanPause[]
  /** Days with a mood log. */
  moodDates: readonly DateKey[]
  /** Days with a sleep log. */
  sleepDates: readonly DateKey[]
  /** Glasses of water logged per day. */
  waterGlasses: Readonly<Record<DateKey, number>>
}
