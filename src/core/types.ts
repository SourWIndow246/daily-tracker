export type DateKey = string // 'YYYY-MM-DD', local time
export type ID = string // uuid v7

export interface BaseRow {
  id: ID
  userId: string | null
  createdAt: number // ms epoch
  updatedAt: number
  deletedAt: number | null // soft delete
  dirty: 0 | 1 // 1 = not yet synced
}

export type CategoryColor =
  'teal' | 'amber' | 'rose' | 'sky' | 'lime' | 'violet' | 'slate' | 'orange'

export interface Habit extends BaseRow {
  name: string
  icon: string // lucide icon name
  color: CategoryColor
  schedule: { kind: 'daily' } | { kind: 'weekly'; timesPerWeek: number }
  archived: boolean
  order: number
}
export interface HabitLog extends BaseRow {
  habitId: ID
  date: DateKey
  done: boolean
}
export interface MoodLog extends BaseRow {
  date: DateKey
  mood: 1 | 2 | 3 | 4 | 5
  energy: 1 | 2 | 3 | 4 | 5
  tags: string[]
  note?: string
}
export interface SleepLog extends BaseRow {
  date: DateKey
  bedTime: string
  wakeTime: string /* 'HH:mm' */
  hours: number
  quality: 1 | 2 | 3 | 4 | 5
}
export interface WaterLog extends BaseRow {
  date: DateKey
  glasses: number
}
export interface Workout extends BaseRow {
  date: DateKey
  type: string
  minutes: number
  intensity: 1 | 2 | 3
  note?: string
}
export interface Expense extends BaseRow {
  date: DateKey
  amount: number /* minor units, integer */
  category: string
  note?: string
}
export interface Budget extends BaseRow {
  category: string
  monthlyLimit: number /* minor units */
}
export interface Task extends BaseRow {
  title: string
  dueDate: DateKey | null
  priority: 1 | 2 | 3
  doneAt: number | null
}
export interface JournalEntry extends BaseRow {
  date: DateKey
  body: string
  prompt?: string
}

export type TableName =
  | 'habits'
  | 'habitLogs'
  | 'moodLogs'
  | 'sleepLogs'
  | 'waterLogs'
  | 'workouts'
  | 'expenses'
  | 'budgets'
  | 'tasks'
  | 'journal'

/** A daily local notification. Device-local: never synced or exported. */
export interface Reminder {
  /** Stable notification id (1 to 3). */
  id: 1 | 2 | 3
  label: string
  body: string
  /** 24h local time, "HH:mm". */
  time: string
  enabled: boolean
}

export interface Settings {
  name: string
  theme: 'light' | 'dark' | 'system'
  accent: CategoryColor
  weekStartsOn: 0 | 1
  waterGoal: number
  sleepGoalHours: number
  lastPulledAt: number // sync cursor
  /** Android app only; lives in this device's settings, not in the synced tables. */
  reminders: Reminder[]
  /** True once the first-run flow has been finished or skipped. */
  onboarded: boolean
}

// ---- Generic helpers used by repo.ts and feature code ----

export interface RowMap {
  habits: Habit
  habitLogs: HabitLog
  moodLogs: MoodLog
  sleepLogs: SleepLog
  waterLogs: WaterLog
  workouts: Workout
  expenses: Expense
  budgets: Budget
  tasks: Task
  journal: JournalEntry
}

/** The stored row type for a table. */
export type RowOf<T extends TableName> = RowMap[T]
/** What callers supply to `create`: the row without the BaseRow bookkeeping fields. */
export type NewRow<T extends TableName> = Omit<RowMap[T], keyof BaseRow>

/** Tables whose rows carry a `date`. */
export type DatedTable =
  'habitLogs' | 'moodLogs' | 'sleepLogs' | 'waterLogs' | 'workouts' | 'expenses' | 'journal'
/** Tables with exactly one live row per day. */
export type DailyTable = 'moodLogs' | 'sleepLogs' | 'waterLogs' | 'journal'

export const TABLE_NAMES = [
  'habits',
  'habitLogs',
  'moodLogs',
  'sleepLogs',
  'waterLogs',
  'workouts',
  'expenses',
  'budgets',
  'tasks',
  'journal',
] as const satisfies readonly TableName[]
