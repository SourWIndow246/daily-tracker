import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { z } from 'zod'
import { db, tableOf } from './db'
import { editedAt } from './editedAt'
import { newId } from './ids'
import { newRowSchemas } from './schema'
import { syncBus } from './syncBus'
import type { DailyTable, DateKey, DatedTable, ID, NewRow, RowOf, TableName } from './types'

export type { DailyTable, DatedTable, NewRow, RowOf } from './types'

type AnyObjectSchema = z.ZodObject

function parseNew<T extends TableName>(table: T, data: NewRow<T>): NewRow<T> {
  // The schema map is checked against NewRow<T> in schema.ts; indexing by a generic key widens it.
  return (newRowSchemas[table] as AnyObjectSchema).parse(data) as NewRow<T>
}

function build<T extends TableName>(data: NewRow<T>): RowOf<T> {
  const now = Date.now()
  // Spreading a generic Omit<> loses the intersection, so the final shape is asserted.
  return {
    ...data,
    id: newId(),
    userId: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    dirty: 1,
  } as unknown as RowOf<T>
}

/** A validated, not-yet-stored row with a fresh id and bookkeeping, for bulk writes inside one transaction. */
export function buildRow<T extends TableName>(table: T, data: NewRow<T>): RowOf<T> {
  return build<T>(parseNew(table, data))
}

export async function create<T extends TableName>(table: T, data: NewRow<T>): Promise<RowOf<T>> {
  const row = build<T>(parseNew(table, data))
  await tableOf(table).add(row)
  syncBus.notify()
  return row
}

/** Changes one stored row, reading it in the same transaction. Fields set to `undefined` are removed. */
async function change(table: TableName, id: ID, patch: Record<string, unknown>): Promise<void> {
  const changed = await tableOf(table)
    .where('id')
    .equals(id)
    .modify((row) => {
      row.updatedAt = editedAt(row)
      row.dirty = 1
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) Reflect.deleteProperty(row, key)
        else Reflect.set(row, key, value)
      }
    })
  if (changed === 0) throw new Error(`Row not found: ${table}/${id}`)
  syncBus.notify()
}

export async function update<T extends TableName>(
  table: T,
  id: ID,
  patch: Partial<NewRow<T>>,
): Promise<void> {
  await change(table, id, (newRowSchemas[table] as AnyObjectSchema).partial().parse(patch))
}

/** Soft delete: the row stays so the deletion can sync. */
export async function remove(table: TableName, id: ID): Promise<void> {
  await change(table, id, { deletedAt: Date.now() })
}

/** Undo a soft delete: revives the same row (same id) so the restore syncs as an edit, not a duplicate. */
export async function restore(table: TableName, id: ID): Promise<void> {
  await change(table, id, { deletedAt: null })
}

/**
 * Create or update the single live row for `date`; revives a soft-deleted one rather than duplicating.
 * A live row keeps fields the caller leaves out (so a Health Connect sleep import keeps a typed quality);
 * pass a key as `undefined` to clear it. A revived row starts fresh: none of the deleted entry's
 * values come back.
 */
export async function upsertForDate<T extends DailyTable>(
  table: T,
  date: DateKey,
  data: NewRow<T>,
): Promise<RowOf<T>> {
  const t = tableOf(table)
  const payload = parseNew(table, { ...data, date })
  const row = await db.transaction('rw', t, async () => {
    const existing = await t.where('date').equals(date).toArray()
    const target = existing.find((r) => r.deletedAt === null) ?? existing[0]
    if (!target) {
      const fresh = build<T>(payload)
      await t.add(fresh)
      return fresh
    }
    const kept =
      target.deletedAt === null
        ? target
        : {
            id: target.id,
            userId: target.userId,
            createdAt: target.createdAt,
            updatedAt: target.updatedAt,
            deletedAt: target.deletedAt,
            dirty: target.dirty,
          }
    const next: Record<string, unknown> = {
      ...kept,
      ...payload,
      deletedAt: null,
      updatedAt: editedAt(target),
      dirty: 1 as const,
    }
    for (const [key, value] of Object.entries(data)) if (value === undefined) delete next[key]
    await t.put(next as unknown as RowOf<T>)
    return next as unknown as RowOf<T>
  })
  syncBus.notify()
  return row
}

// ---- Live hooks (all exclude soft-deleted rows; `undefined` means still loading) ----

/**
 * All live rows of a table. Wrap `filter` in useCallback (or hoist it) if consumers depend on
 * the returned array's identity.
 */
export function useRows<T extends TableName>(
  table: T,
  filter?: (r: RowOf<T>) => boolean,
): RowOf<T>[] | undefined {
  const rows = useLiveQuery(
    () =>
      tableOf(table)
        .filter((r) => r.deletedAt === null)
        .toArray(),
    [table],
  )
  return useMemo(() => (rows && filter ? rows.filter(filter) : rows), [rows, filter])
}

export function useRowsInRange<T extends DatedTable>(
  table: T,
  from: DateKey,
  to: DateKey,
): RowOf<T>[] | undefined {
  return useLiveQuery(
    () =>
      tableOf(table)
        .where('date')
        .between(from, to, true, true)
        .filter((r) => r.deletedAt === null)
        .toArray(),
    [table, from, to],
  )
}

/** `undefined` while loading, `null` when the day has no row. */
export function useForDate<T extends DailyTable>(
  table: T,
  date: DateKey,
): RowOf<T> | undefined | null {
  return useLiveQuery(async () => {
    const row = await tableOf(table)
      .where('date')
      .equals(date)
      .filter((r) => r.deletedAt === null)
      .first()
    return row ?? null
  }, [table, date])
}

/**
 * `useForDate` plus whether the row really is the one for `date`: while `fresh` is false the row
 * is still the previously selected day's (or undefined), so it must not feed "did this just change" logic.
 */
export function useForDateStatus<T extends DailyTable>(
  table: T,
  date: DateKey,
): { row: RowOf<T> | undefined | null; fresh: boolean } {
  const res = useLiveQuery(async () => {
    const row = await tableOf(table)
      .where('date')
      .equals(date)
      .filter((r) => r.deletedAt === null)
      .first()
    return { date, row: row ?? null }
  }, [table, date])
  return { row: res?.row, fresh: res !== undefined && res.date === date }
}
