import type { RowOf, TableName } from '../types'

/** Postgres table for each local table (see supabase/migrations/0001_init.sql). */
export const PG_TABLE: Record<TableName, string> = {
  habits: 'habits',
  habitLogs: 'habit_logs',
  moodLogs: 'mood_logs',
  sleepLogs: 'sleep_logs',
  waterLogs: 'water_logs',
  workouts: 'workouts',
  expenses: 'expenses',
  budgets: 'budgets',
  tasks: 'tasks',
  journal: 'journal',
  weightLogs: 'weight_logs',
  periodLogs: 'period_logs',
  badHabits: 'bad_habits',
  badHabitLogs: 'bad_habit_logs',
  pauses: 'pauses',
  stepLogs: 'step_logs',
  medications: 'medications',
  medLogs: 'med_logs',
  focusSessions: 'focus_sessions',
  recurringExpenses: 'recurring_expenses',
  incomes: 'incomes',
  naps: 'naps',
}

// `order` and `from` are reserved words in SQL, so their columns are `sort_order` and `from_date`.
const RENAMED: Record<string, string> = { order: 'sort_order', from: 'from_date' }
const RENAMED_BACK: Record<string, string> = { sort_order: 'order', from_date: 'from' }

/**
 * Columns that are `undefined` locally but NULL on the server. Every other null is a real value:
 * `pauses.until`, `focusSessions.taskId`, `tasks.dueDate` and `tasks.doneAt` must stay null, so they are
 * deliberately NOT listed here.
 */
const OPTIONAL_KEYS = new Set([
  'note',
  'prompt',
  'time',
  'source',
  'phoneSensorSteps',
  'target',
  'unit',
  'restDays',
  'reminderTime',
  'count',
  'skipped',
  'recurringId',
  'dose',
  'label',
])
/** Optional columns per table: always sent, as NULL when cleared, so the server forgets the old value. */
const OPTIONAL_COLUMNS: Partial<Record<TableName, readonly string[]>> = {
  habits: ['target', 'unit', 'restDays', 'reminderTime'],
  habitLogs: ['count', 'skipped'],
  sleepLogs: ['source'],
  stepLogs: ['phoneSensorSteps'],
  moodLogs: ['note'],
  workouts: ['note'],
  expenses: ['note', 'recurringId'],
  journal: ['prompt'],
  weightLogs: ['time', 'note', 'source'],
  periodLogs: ['note'],
  badHabits: ['note'],
  pauses: ['note'],
  medications: ['dose', 'note'],
  focusSessions: ['label'],
  recurringExpenses: ['note'],
  incomes: ['note'],
}
/** Bookkeeping that never travels: `dirty` is local, `synced_at` is the server's own cursor. */
const LOCAL_ONLY = new Set(['dirty'])
const SERVER_ONLY = new Set(['synced_at'])

const snake = (k: string) => RENAMED[k] ?? k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const camel = (k: string) =>
  RENAMED_BACK[k] ?? k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

/** App row -> database row. */
export function toWire<T extends TableName>(table: T, row: RowOf<T>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    if (LOCAL_ONLY.has(k) || v === undefined) continue
    out[snake(k)] = v
  }
  for (const k of OPTIONAL_COLUMNS[table] ?? []) if (!(snake(k) in out)) out[snake(k)] = null
  return out
}

/**
 * Database row -> app-shaped object WITHOUT `dirty` (the engine adds it, then zod validates).
 * Returns null for anything that is not an object.
 */
export function fromWire(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (SERVER_ONLY.has(k)) continue
    const key = camel(k)
    if (v === null && OPTIONAL_KEYS.has(key)) continue
    out[key] = v
  }
  return out
}
