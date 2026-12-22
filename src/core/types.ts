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
  /** Count-based habit (e.g. read 20 pages): the daily goal, an integer 2..100000. Unset = plain done/not done. */
  target?: number
  /** What `target` counts, 1..24 chars (e.g. "pages"). */
  unit?: string
  /** Planned days off, weekdays 0 (Sunday) to 6, unique. Only meaningful for daily habits. */
  restDays?: number[]
  /** Per-habit reminder, 24h "HH:mm". */
  reminderTime?: string
}
export interface HabitLog extends BaseRow {
  habitId: ID
  date: DateKey
  /** For a count-based habit, true means `count` reached the target. Always the source of truth for "done". */
  done: boolean
  /** Progress for a count-based habit, integer 0..1_000_000. */
  count?: number
  /** An ad-hoc rest day: neither done nor missed. */
  skipped?: boolean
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
  source?: SleepSource
}
export type SleepSource = 'manual' | 'health-connect'
/** Daytime sleep. Several per day are allowed; their minutes count toward that day's sleep total. */
export interface Nap extends BaseRow {
  date: DateKey
  minutes: number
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
  /** The recurring expense that created this row. At most one live expense per recurringId per calendar month (kept by the posting code). */
  recurringId?: ID
}
/** Money credited to the user. Tracked apart from expenses: it never reduces any spending total or budget. */
export interface Income extends BaseRow {
  date: DateKey
  amount: number /* minor units, integer > 0 */
  /** Where it came from, like an expense category (Salary, Refund...). */
  source: string
  note?: string
}
export interface Budget extends BaseRow {
  category: string
  monthlyLimit: number /* minor units */
}
export type WeightSource = 'manual' | 'import' | 'health-connect'
/** One weighing. Several per day are allowed; the day's value is the latest. Always stored in kg. */
export interface WeightLog extends BaseRow {
  date: DateKey
  time?: string /* 'HH:mm' */
  weightKg: number
  note?: string
  source?: WeightSource
}
export const FLOW_LEVELS = ['spotting', 'light', 'medium', 'heavy'] as const
export type FlowLevel = (typeof FLOW_LEVELS)[number]
export const CYCLE_SYMPTOMS = [
  'cramps',
  'headache',
  'bloating',
  'mood_swings',
  'tender_breasts',
  'acne',
  'tired',
] as const
export type CycleSymptom = (typeof CYCLE_SYMPTOMS)[number]
/** One logged period day (at most one live row per day). Sensitive: stays on this device unless the user syncs. */
export interface PeriodLog extends BaseRow {
  date: DateKey
  flow: FlowLevel
  symptoms: CycleSymptom[]
  note?: string
}
/** Something the person is trying to stop doing. */
export interface BadHabit extends BaseRow {
  name: string
  /** Why they are quitting (optional). */
  note?: string
  archived: boolean
  order: number
}
/** `clean: true` means the person did NOT do the bad habit on `date`. One live row per habit and day. */
export interface BadHabitLog extends BaseRow {
  badHabitId: ID
  date: DateKey
  clean: boolean
}
/** Holiday / pause mode: days in [from, until] are neutral for habit streaks. `until: null` = still paused. */
export interface Pause extends BaseRow {
  from: DateKey
  until: DateKey | null
  note?: string
}
export type StepSource = 'manual' | 'health-connect' | 'phone-sensor'
/** Steps for one day (at most one live row per day). */
export interface StepLog extends BaseRow {
  date: DateKey
  steps: number
  source: StepSource
  /** Phone measurement retained when Health Connect supplied the displayed total. */
  phoneSensorSteps?: number | undefined
}
export interface Medication extends BaseRow {
  name: string
  /** e.g. "500 mg", up to 40 chars. */
  dose?: string
  /** One "HH:mm" per dose per day: 1..6 entries, strictly ascending. */
  times: string[]
  archived: boolean
  order: number
  note?: string
}
/** One dose taken (or not) on a day. `slot` indexes `Medication.times`. One live row per medication, date and slot. */
export interface MedLog extends BaseRow {
  medicationId: ID
  date: DateKey
  slot: number
  taken: boolean
}
/** A finished focus (pomodoro) session. */
export interface FocusSession extends BaseRow {
  date: DateKey
  startedAt: number /* epoch ms */
  minutes: number
  taskId: ID | null
  label?: string
}
/** An expense that repeats monthly. The posting code creates the Expense rows. */
export interface RecurringExpense extends BaseRow {
  amount: number /* minor units, integer > 0 */
  category: string
  note?: string
  /** 1..31; months shorter than this post on their last day. */
  dayOfMonth: number
  /** First month it posts, 'YYYY-MM'. */
  startMonth: string
  active: boolean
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
  | 'periodLogs'
  | 'badHabits'
  | 'badHabitLogs'
  | 'pauses'
  | 'stepLogs'
  | 'medications'
  | 'medLogs'
  | 'focusSessions'
  | 'recurringExpenses'
  | 'incomes'
  | 'naps'

/** A daily local notification. Device-local: never synced or exported. */
export interface Reminder {
  /** Stable notification id (1 to 3). */
  id: 1 | 2 | 3
  label: string
  body: string
  /** 24h local time, "HH:mm". For the Water reminder this is the first time of the day. */
  time: string
  /** Water only: minutes between reminders (30 to 720). Missing on old saved data: migrated on read. */
  everyMinutes?: number
  /** Water only: last time of the day, "HH:mm", inclusive. Must not be before `time`. */
  until?: string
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
  /** Reminders for each dose of each medicine (this device). */
  medicineReminders: boolean
  /** Leave out reminders for things already logged today (this device). */
  skipIfLogged: boolean
  /** True once the first-run flow has been finished or skipped. */
  onboarded: boolean
  /** Today's habits card shows only its first few rows (this device). */
  habitsCollapsed: boolean
  /** Which Today cards show and in what order ("Edit Today"). Ids missing from `order` keep their registry position. */
  todayCards: TodayCards
  /** Asked once in first run; null until answered (or skipped). Stays on this device. */
  gender: Gender | null
  /**
   * Cycle tracker on or off. null follows the default: on when gender is 'female'.
   * Anyone can turn it on or off in Settings.
   */
  cycleTracking: boolean | null
  /** Where the Today island looks up the weather; null = weather off. Stays on this device. */
  weatherLocation: WeatherLocation | null
  /** App lock (PIN, optional fingerprint). null = off. Stays on this device: never synced or exported. */
  appLock: AppLock | null
  /** Focus timer lengths in minutes. Stays on this device. */
  focus: { minutes: number; breakMinutes: number }
  /** Daily steps goal for the Steps card. */
  stepsGoal: number
  /** Android Health Connect sync. Stays on this device: never exported, never synced. */
  healthConnect: HealthConnectSettings
}

export interface HealthConnectSettings {
  /** Connected: sync runs at start and on resume. */
  enabled: boolean
  steps: boolean
  sleep: boolean
  weight: boolean
  /** When the last complete sync finished (ms since epoch), or null if none has. */
  lastSyncAt: number | null
}

/** Minutes away before the app locks again; 0 locks as soon as it is backgrounded. */
export type LockAfter = 0 | 1 | 5

export interface AppLock {
  /** Base64 of the random 16-byte PBKDF2 salt. */
  salt: string
  /** Base64 of the derived key. The PIN itself is never stored. */
  hash: string
  /** PBKDF2-SHA256 iteration count the hash was made with. */
  iterations: number
  /** Digits in the PIN (4 to 6), so the lock screen knows how many dots to show. */
  length: number
  lockAfterMinutes: LockAfter
  /** Android only: offer the fingerprint prompt before the PIN. */
  biometric: boolean
  /** Wrong PIN tries since the last unlock; survives a reload so the wait cannot be skipped. */
  failed: number
  /** Epoch ms until which PIN entry is paused after too many wrong tries (0 = not waiting). */
  lockedUntil: number
}

export interface TodayCards {
  order: string[]
  hidden: string[]
}

export interface WeatherLocation {
  lat: number
  lon: number
  name: string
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
  periodLogs: PeriodLog
  badHabits: BadHabit
  badHabitLogs: BadHabitLog
  pauses: Pause
  stepLogs: StepLog
  medications: Medication
  medLogs: MedLog
  focusSessions: FocusSession
  recurringExpenses: RecurringExpense
  incomes: Income
  naps: Nap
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
  | 'periodLogs'
  | 'badHabitLogs'
  | 'stepLogs'
  | 'medLogs'
  | 'focusSessions'
  | 'incomes'
  | 'naps'
/** Tables with exactly one live row per day. */
export type DailyTable =
  'moodLogs' | 'sleepLogs' | 'waterLogs' | 'journal' | 'periodLogs' | 'stepLogs'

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
  'periodLogs',
  'badHabits',
  'badHabitLogs',
  'pauses',
  'stepLogs',
  'medications',
  'medLogs',
  'focusSessions',
  'recurringExpenses',
  'incomes',
  'naps',
] as const satisfies readonly TableName[]
