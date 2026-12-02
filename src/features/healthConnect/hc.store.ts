import { tableOf } from '@/core/db'
import { saveMeasuredSteps } from '@/features/steps/saveMeasuredSteps'
import { create, upsertForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import type { HcStore } from './hc.sync'

/** Reads live rows in a day range, so a deleted entry is not mistaken for a manual one. */
async function liveIn<T extends 'stepLogs' | 'sleepLogs' | 'weightLogs'>(
  table: T,
  from: DateKey,
  to: DateKey,
) {
  const rows = await tableOf(table).where('date').between(from, to, true, true).toArray()
  return rows.filter((r) => r.deletedAt === null)
}

/** The sync's database side, through the repo so rows are validated, marked dirty and synced. */
export function createRepoStore(): HcStore {
  return {
    async stepsIn({ startDate, endDate }) {
      const rows = await liveIn('stepLogs', startDate, endDate)
      return new Map(rows.map((r) => [r.date, { steps: r.steps, source: r.source }]))
    },
    async sleepIn({ startDate, endDate }) {
      const rows = await liveIn('sleepLogs', startDate, endDate)
      return new Map(
        rows.map((r) => [
          r.date,
          { bedTime: r.bedTime, wakeTime: r.wakeTime, hours: r.hours, source: r.source },
        ]),
      )
    },
    async weightsIn({ startDate, endDate }) {
      const rows = await liveIn('weightLogs', startDate, endDate)
      return rows.map((r) => ({ date: r.date, time: r.time, weightKg: r.weightKg }))
    },
    async writeSteps(rows) {
      for (const r of rows) await saveMeasuredSteps(r)
    },
    async writeSleep(rows) {
      for (const r of rows) await upsertForDate('sleepLogs', r.date, r)
    },
    async writeWeights(rows) {
      for (const r of rows) await create('weightLogs', r)
    },
  }
}
