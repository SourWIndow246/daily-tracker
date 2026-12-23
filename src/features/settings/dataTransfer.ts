/**
 * Export, import and wipe of the whole local database.
 *
 * This is a data-layer module (no React). It talks to Dexie directly because `repo.ts` offers only
 * single-row writes and cannot do a bulk, timestamp-preserving merge; the same reasoning as the sync
 * engine. Imported rows are marked `dirty` and `syncBus.notify()` is called so they upload.
 */
import { z } from 'zod'
import { isNative } from '@/core/platform'
import { db, tableOf } from '@/core/db'
import { rowSchemas, settingsSchema } from '@/core/schema'
import { getSettings, setSettings } from '@/core/settings'
import { FOCUS_STORAGE_KEY } from '@/features/focus/focus.timer'
import { LOCK_HINT_KEY } from '@/features/lock/lockHint'
import { clearWeatherCache } from '@/features/today/weather/weather.cache'
import { dedupeDailyRows } from '@/core/sync'
import { syncBus } from '@/core/syncBus'
import {
  TABLE_NAMES,
  type DailyTable,
  type RowOf,
  type Settings,
  type TableName,
} from '@/core/types'

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024
const APP_ID = 'daily-tracker'
const FORMAT_VERSION = 1
const DAILY: readonly DailyTable[] = [
  'moodLogs',
  'sleepLogs',
  'waterLogs',
  'journal',
  'periodLogs',
  'stepLogs',
]

/** A row as it appears in a file: no local bookkeeping (`dirty`) and no account (`userId`). */
export type ExportRow<T extends TableName> = Omit<RowOf<T>, 'dirty' | 'userId'>
const DEVICE_SETTINGS = [
  'lastPulledAt',
  'reminders',
  'medicineReminders',
  'skipIfLogged',
  'weatherLocation',
  'appLock',
  'healthConnect',
] as const
type DeviceSetting = (typeof DEVICE_SETTINGS)[number]

/** Device-only settings (sync cursor, reminders, weather location, app lock, Health Connect) never travel in a file. */
export type ExportSettings = Omit<Settings, DeviceSetting>

export interface ExportFile {
  app: typeof APP_ID
  version: typeof FORMAT_VERSION
  exportedAt: string
  settings: ExportSettings
  tables: { [T in TableName]: ExportRow<T>[] }
}

/** What a validated import looks like: any subset of the tables may be present. */
export interface ImportFile {
  settings: Partial<ExportSettings>
  tables: { [T in TableName]?: ExportRow<T>[] }
}

export const TABLE_LABELS: Record<TableName, string> = {
  habits: 'Habits',
  habitLogs: 'Habit check-ins',
  moodLogs: 'Mood',
  sleepLogs: 'Sleep',
  waterLogs: 'Water',
  workouts: 'Workouts',
  expenses: 'Expenses',
  budgets: 'Budgets',
  tasks: 'Tasks',
  journal: 'Journal',
  weightLogs: 'Weight',
  periodLogs: 'Cycle',
  badHabits: 'Bad habits',
  badHabitLogs: 'Bad habit check-ins',
  pauses: 'Pauses',
  stepLogs: 'Steps',
  medications: 'Medications',
  medLogs: 'Medication doses',
  focusSessions: 'Focus sessions',
  recurringExpenses: 'Recurring expenses',
  incomes: 'Income',
  naps: 'Naps',
}

/** Copy of an object without the named keys. */
function without<T extends object, K extends string>(obj: T, ...keys: K[]): Omit<T, K> {
  const copy = { ...obj } as Record<string, unknown>
  for (const k of keys) delete copy[k]
  return copy as Omit<T, K>
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// ---------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------

export async function buildExport(now: Date = new Date()): Promise<ExportFile> {
  const settings = without(await getSettings(), ...DEVICE_SETTINGS)
  const tables: Record<string, unknown[]> = {}
  for (const name of TABLE_NAMES) {
    const rows = await tableOf(name).toArray()
    tables[name] = rows.map((r) => without(r, 'dirty', 'userId')).sort(byId)
  }
  return {
    app: APP_ID,
    version: FORMAT_VERSION,
    exportedAt: now.toISOString(),
    settings,
    // Each key was filled from its own table above.
    tables: tables as ExportFile['tables'],
  }
}

export function exportFileName(now: Date = new Date(), suffix = 'json'): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return `daily-tracker-${day}.${suffix}`
}

// ---------------------------------------------------------------------------------------------
// CSV (one table, live rows only)
// ---------------------------------------------------------------------------------------------

/** Oldest day first; rows without a day, such as habits, by when they were made. */
const byDay = (a: RowOf<TableName>, b: RowOf<TableName>) => {
  const day = (r: RowOf<TableName>) => ('date' in r && typeof r.date === 'string' ? r.date : '')
  return day(a).localeCompare(day(b)) || a.createdAt - b.createdAt || byId(a, b)
}

function csvCell(value: unknown): string {
  let text: string
  if (value === null || value === undefined) text = ''
  else if (typeof value === 'object') text = JSON.stringify(value)
  else text = String(value)
  // A text cell that starts like a formula would run when opened in a spreadsheet: defuse it.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export async function tableToCsv(table: TableName): Promise<string> {
  const columns = Object.keys((rowSchemas[table] as z.ZodObject).shape).filter(
    (k) => k !== 'dirty' && k !== 'userId',
  )
  const rows = (
    await tableOf(table)
      .filter((r) => r.deletedAt === null)
      .toArray()
  ).sort(byDay)
  const lines = [columns.join(',')]
  for (const row of rows) {
    const record = row as unknown as Record<string, unknown>
    lines.push(columns.map((c) => csvCell(record[c])).join(','))
  }
  return lines.join('\r\n') + '\r\n'
}

// ---------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------

const importRowSchema = (table: TableName) =>
  (rowSchemas[table] as z.ZodObject)
    .omit({ dirty: true, userId: true })
    // Postgres rejects non-uuid ids, so a row with one could never sync.
    .extend({ id: z.uuid() })

const importSchema = z.object({
  app: z.literal(APP_ID),
  version: z.literal(FORMAT_VERSION),
  exportedAt: z.string().optional(),
  settings: settingsSchema
    .omit({
      lastPulledAt: true,
      reminders: true,
      medicineReminders: true,
      skipIfLogged: true,
      weatherLocation: true,
      appLock: true,
      healthConnect: true,
    })
    .default({}),
  tables: z.object(
    Object.fromEntries(TABLE_NAMES.map((t) => [t, z.array(importRowSchema(t)).optional()])),
  ),
})

export type ParseResult =
  | { ok: true; file: ImportFile; counts: Record<TableName, number>; total: number }
  | { ok: false; message: string }

const fail = (message: string): ParseResult => ({ ok: false, message })

function describeIssue(issue: z.core.$ZodIssue): string {
  const [head, table, index, field] = issue.path
  if (head === 'tables' && typeof table === 'string' && table in TABLE_LABELS) {
    const label = TABLE_LABELS[table as TableName]
    if (typeof index === 'number') {
      const where = typeof field === 'string' ? `, ${field}` : ''
      return `${label}, entry ${index + 1}${where}: ${issue.message}`
    }
    return `${label}: ${issue.message}`
  }
  const where = issue.path.map(String).join(' > ')
  return where ? `${where}: ${issue.message}` : issue.message
}

/** Check a whole file before anything is written. Never throws. */
export function parseImport(text: string, byteLength: number = text.length): ParseResult {
  if (byteLength > MAX_IMPORT_BYTES)
    return fail('That file is bigger than 20 MB, so it was not read.')

  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return fail("That file isn't valid JSON. Choose a file exported from Daily Tracker.")
  }

  const probe = json as { app?: unknown; version?: unknown } | null
  if (typeof probe !== 'object' || probe === null || probe.app !== APP_ID) {
    return fail("This doesn't look like a Daily Tracker export.")
  }
  if (typeof probe.version === 'number' && probe.version > FORMAT_VERSION) {
    return fail(
      `This export is from a newer version of the app (format ${probe.version}). Update the app, then try again.`,
    )
  }

  const parsed = importSchema.safeParse(json)
  if (!parsed.success) {
    const [first, ...others] = parsed.error.issues
    const more = others.length
      ? ` (and ${others.length} more problem${others.length > 1 ? 's' : ''})`
      : ''
    return fail(
      `Can't import this file. ${first ? describeIssue(first) : 'It is malformed.'}${more}`,
    )
  }

  const counts = Object.fromEntries(
    TABLE_NAMES.map((t) => [t, (parsed.data.tables[t] as unknown[] | undefined)?.length ?? 0]),
  ) as Record<TableName, number>
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  // Every row passed its table's schema above, which is exactly what ImportFile promises.
  return { ok: true, file: parsed.data as unknown as ImportFile, counts, total }
}

export interface ImportResult {
  added: number
  updated: number
  /** Rows skipped because this device already has a newer copy. */
  kept: number
}

/** Merge by id, last write wins on `updatedAt`. Imported rows are queued for sync. */
export async function applyImport(file: ImportFile): Promise<ImportResult> {
  const result: ImportResult = { added: 0, updated: 0, kept: 0 }
  const stores = TABLE_NAMES.map((t) => tableOf(t))

  await db.transaction('rw', stores, async () => {
    for (const name of TABLE_NAMES) {
      const incoming = (file.tables[name] ?? []) as ExportRow<typeof name>[]
      if (incoming.length === 0) continue
      const t = tableOf(name)
      const locals = await t.bulkGet(incoming.map((r) => r.id))
      const writes: RowOf<TableName>[] = []
      incoming.forEach((row, i) => {
        const local = locals[i]
        if (local && local.updatedAt > row.updatedAt) {
          result.kept++
          return
        }
        if (local) result.updated++
        else result.added++
        writes.push({ ...row, userId: local?.userId ?? null, dirty: 1 } as RowOf<TableName>)
      })
      await t.bulkPut(writes as never[])
    }
  })

  const { settings } = file
  if (Object.keys(settings).length > 0) await setSettings(settings)
  for (const table of DAILY) await dedupeDailyRows(table)
  syncBus.notify()
  return result
}

// ---------------------------------------------------------------------------------------------
// Wipe
// ---------------------------------------------------------------------------------------------

/** Device-side keys outside IndexedDB that would otherwise outlive "delete all local data". */
function clearLocalStorageLeftovers(): void {
  clearWeatherCache()
  try {
    localStorage.removeItem(FOCUS_STORAGE_KEY)
    localStorage.removeItem(LOCK_HINT_KEY)
  } catch {
    // Storage blocked: nothing was written there either.
  }
}

/** Remove every row and every stored setting from this device. Settings fall back to defaults. */
export async function wipeLocalData(): Promise<void> {
  clearLocalStorageLeftovers()
  const wipe = () =>
    db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) await t.clear()
    })
  if (isNative()) {
    const { withPhoneStepsCleared } = await import('@/features/steps/phoneSteps')
    await withPhoneStepsCleared(wipe)
  } else {
    await wipe()
  }
}
