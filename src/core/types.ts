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
  | 'teal'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'lime'
  | 'violet'
  | 'slate'
  | 'orange'
  | 'emerald'
  | 'cyan'
  | 'indigo'
  | 'fuchsia'
  | 'pink'
  | 'red'
  | 'yellow'
  | 'stone'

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
export type WeightSource = 'manual' | 'import'
/** One weighing. Several per day are allowed; the day's value is the latest. Always stored in kg. */
export interface WeightLog extends BaseRow {
  date: DateKey
  time?: string /* 'HH:mm' */
  weightKg: number
  note?: string
  source?: WeightSource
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
  | 'weightLogs'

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
  /** Display and input unit for body weight. Weights are always stored in kg. */
  weightUnit: 'kg' | 'lb'
  /** Goal body weight in kg, or null when none is set. */
  goalWeightKg: number | null
  lastPulledAt: number // sync cursor
  /** Android app only; lives in this device's settings, not in the synced tables. */
  reminders: Reminder[]
  /** True once the first-run flow has been finished or skipped. */
  onboarded: boolean
  /** Today's habits section shows only the first two tiles (this device). */
  habitsCollapsed: boolean
  /** Asked once in first run; null until answered (or skipped). Stays on this device. */
  gender: Gender | null
  /**
   * Cycle tracker on or off. null follows the default: on when gender is 'female'.
   * Anyone can turn it on or off in Settings.
   */
  cycleTracking: boolean | null
}

export type Gender = 'female' | 'male' | 'nonbinary' | 'unspecified'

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
  weightLogs: WeightLog
}

/** The stored row type for a table. */
export type RowOf<T extends TableName> = RowMap[T]
/** What callers supply to `create`: the row without the BaseRow bookkeeping fields. */
export type NewRow<T extends TableName> = Omit<RowMap[T], keyof BaseRow>

/** Tables whose rows carry a `date`. */
export type DatedTable =
  | 'habitLogs'
  | 'moodLogs'
  | 'sleepLogs'
  | 'waterLogs'
  | 'workouts'
  | 'expenses'
  | 'journal'
  | 'weightLogs'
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
  'weightLogs',
] as const satisfies readonly TableName[]
