import { useMemo } from 'react'
import { db } from '@/core/db'
import { editedAt } from '@/core/editedAt'
import { todayKey } from '@/core/dates'
import { buildRow, useRows } from '@/core/repo'
import { newRowSchemas } from '@/core/schema'
import { syncBus } from '@/core/syncBus'
import type { CycleSymptom, DateKey, FlowLevel, PeriodLog } from '@/core/types'
import { project, summarize, type CycleSummary, type Projection } from './cycle.logic'

export interface DayValues {
  flow: FlowLevel
  symptoms: CycleSymptom[]
  note: string
}

/**
 * Create or replace the one row for `date`. A soft-deleted row for that day is revived (same id), and a
 * cleared note is really cleared, so nothing from an earlier entry comes back.
 */
export async function saveDay(date: DateKey, v: DayValues): Promise<void> {
  const note = v.note.trim()
  const clean = newRowSchemas.periodLogs.parse({
    date,
    flow: v.flow,
    symptoms: v.symptoms,
    ...(note ? { note } : {}),
  })
  await db.transaction('rw', db.periodLogs, async () => {
    const rows = await db.periodLogs.where('date').equals(date).toArray()
    const target = rows.find((r) => r.deletedAt === null) ?? rows[0]
    if (!target) {
      await db.periodLogs.add(buildRow('periodLogs', clean))
      return
    }
    const next: PeriodLog = {
      ...target,
      ...clean,
      deletedAt: null,
      updatedAt: editedAt(target),
      dirty: 1,
    }
    if (clean.note === undefined) delete next.note
    await db.periodLogs.put(next)
  })
  syncBus.notify()
}

export interface CycleData {
  /** `undefined` while loading. */
  rows: PeriodLog[] | undefined
  byDate: ReadonlyMap<DateKey, PeriodLog>
  summary: CycleSummary
  projection: Projection
  today: DateKey
}

/** Live logs plus everything derived from them. */
export function useCycle(): CycleData {
  const rows = useRows('periodLogs')
  const today = todayKey()
  return useMemo(() => {
    const list = rows ?? []
    const summary = summarize(list, today)
    return {
      rows,
      byDate: new Map(list.map((r) => [r.date, r])),
      summary,
      projection: project(summary, today),
      today,
    }
  }, [rows, today])
}
