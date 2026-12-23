import { db } from '@/core/db'
import { buildRow, create, remove, update } from '@/core/repo'
import { syncBus } from '@/core/syncBus'
import type { DateKey, WeightLog } from '@/core/types'
import { planImport, type ImportRow } from './weight.import'

export interface WeightInput {
  date: DateKey
  time?: string | undefined
  weightKg: number
  note?: string | undefined
}

/** One manual weigh-in. Optional fields are left out rather than stored empty. */
export function addWeight(input: WeightInput): Promise<WeightLog> {
  return create('weightLogs', {
    date: input.date,
    weightKg: input.weightKg,
    ...(input.time ? { time: input.time } : {}),
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    source: 'manual',
  })
}

/**
 * Changes a weigh-in. A corrected reading from Health Connect becomes the person's own entry, and
 * the reading itself stays behind as deleted: changed in place, the phone would find its reading
 * missing and add it again.
 */
export async function changeWeight(row: WeightLog, input: WeightInput): Promise<void> {
  const hundredths = (kg: number) => Math.round(kg * 100)
  const moved =
    input.date !== row.date ||
    input.time !== row.time ||
    hundredths(input.weightKg) !== hundredths(row.weightKg)
  if (row.source === 'health-connect' && moved) {
    await addWeight(input)
    await remove('weightLogs', row.id)
    return
  }
  await update('weightLogs', row.id, {
    date: input.date,
    weightKg: input.weightKg,
    time: input.time,
    note: input.note,
  })
}

export interface ImportSummary {
  added: number
  duplicates: number
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const CHUNK = 1000

/**
 * Stores parsed rows in ONE Dexie transaction, skipping any whose day and weight (to 0.1 kg) are
 * already stored. Rows are validated and built in slices with a yield in between, so a 10,000-row
 * file does not freeze the page; the write itself is a single `bulkAdd`.
 */
export async function importWeights(rows: readonly ImportRow[]): Promise<ImportSummary> {
  if (rows.length === 0) return { added: 0, duplicates: 0 }

  // Build (and so validate) everything first; nothing is written if any row is invalid.
  const built: WeightLog[] = []
  for (let i = 0; i < rows.length; i += CHUNK) {
    for (const r of rows.slice(i, i + CHUNK)) {
      built.push(
        buildRow('weightLogs', {
          date: r.date,
          weightKg: r.weightKg,
          ...(r.time ? { time: r.time } : {}),
          source: 'import',
        }),
      )
    }
    if (i + CHUNK < rows.length) await yieldToUi()
  }
  const summary = await db.transaction('rw', db.weightLogs, async () => {
    const first = rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0]?.date ?? '')
    const last = rows.reduce((m, r) => (r.date > m ? r.date : m), rows[0]?.date ?? '')
    const existing = await db.weightLogs.where('date').between(first, last, true, true).toArray()
    const plan = planImport(rows, existing)
    const keep = new Set(plan.toAdd)
    const fresh = built.filter((_, i) => {
      const row = rows[i]
      return row !== undefined && keep.has(row)
    })
    if (fresh.length > 0) await db.weightLogs.bulkAdd(fresh)
    return { added: fresh.length, duplicates: plan.duplicates }
  })
  if (summary.added > 0) syncBus.notify()
  return summary
}

/** How many of `rows` would be skipped as duplicates right now, for the preview. */
export async function countDuplicates(rows: readonly ImportRow[]): Promise<number> {
  if (rows.length === 0) return 0
  const first = rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0]?.date ?? '')
  const last = rows.reduce((m, r) => (r.date > m ? r.date : m), rows[0]?.date ?? '')
  const existing = await db.weightLogs.where('date').between(first, last, true, true).toArray()
  return planImport(rows, existing).duplicates
}
