import { db } from '@/core/db'
import { upsertForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'

/** Current glasses for the day; 0 when nothing is logged. Read-only, never writes. */
export async function getGlasses(date: DateKey): Promise<number> {
  const rows = await db.waterLogs.where('date').equals(date).toArray()
  return rows.find((r) => r.deletedAt === null)?.glasses ?? 0
}

export async function setGlasses(date: DateKey, glasses: number): Promise<number> {
  const n = Math.max(0, Math.round(glasses))
  await upsertForDate('waterLogs', date, { date, glasses: n })
  return n
}

/** Instant "+1 glass". Returns the new total. */
export async function addGlass(date: DateKey): Promise<number> {
  return setGlasses(date, (await getGlasses(date)) + 1)
}

/** Quick-add entry point: adds a glass and returns the toast message. */
export async function quickAddWater(date: DateKey): Promise<string> {
  const n = await addGlass(date)
  return `Water: ${n} ${n === 1 ? 'glass' : 'glasses'} today`
}
