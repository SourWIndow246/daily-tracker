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
}

// `order` is a reserved word in SQL, so its column is `sort_order`.
const RENAMED: Record<string, string> = { order: 'sort_order' }
const RENAMED_BACK: Record<string, string> = { sort_order: 'order' }

/** Columns that are `undefined` locally but NULL on the server. Every other null is a real value. */
const OPTIONAL_KEYS = new Set(['note', 'prompt'])
/** Bookkeeping that never travels: `dirty` is local, `synced_at` is the server's own cursor. */
const LOCAL_ONLY = new Set(['dirty'])
const SERVER_ONLY = new Set(['synced_at'])

const snake = (k: string) => RENAMED[k] ?? k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const camel = (k: string) =>
  RENAMED_BACK[k] ?? k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

/** App row -> database row. */
export function toWire<T extends TableName>(_table: T, row: RowOf<T>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    if (LOCAL_ONLY.has(k) || v === undefined) continue
    out[snake(k)] = v
  }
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
