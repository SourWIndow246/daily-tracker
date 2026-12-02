import { db } from '@/core/db'
import { upsertForDate } from '@/core/repo'
import type { NewRow } from '@/core/types'

/** Both devices can measure the same walk. Keep one daily total and respect manual entries. */
export async function saveMeasuredSteps(row: NewRow<'stepLogs'>) {
  await db.transaction('rw', db.stepLogs, async () => {
    const current = await db.stepLogs
      .where('date')
      .equals(row.date)
      .filter((r) => r.deletedAt === null)
      .first()
    if (current) {
      if (current.source === 'manual' || current.steps === row.steps) return
      if (
        (row.source === 'phone-sensor' || current.source === 'phone-sensor') &&
        current.steps > row.steps
      )
        return
    }
    await upsertForDate('stepLogs', row.date, row)
  })
}
