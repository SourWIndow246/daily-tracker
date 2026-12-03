import { db } from '@/core/db'
import { upsertForDate } from '@/core/repo'
import type { NewRow } from '@/core/types'

type Measurement = Pick<NewRow<'stepLogs'>, 'date' | 'steps'> & {
  source: 'phone-sensor' | 'health-connect'
}

/** Phone and Health Connect can measure the same walk. Use the higher daily total. */
export async function saveMeasuredSteps(row: Measurement) {
  await db.transaction('rw', db.stepLogs, async () => {
    const current = await db.stepLogs
      .where('date')
      .equals(row.date)
      .filter((r) => r.deletedAt === null)
      .first()
    if (current && current.source !== 'phone-sensor' && current.source !== 'health-connect') return

    const storedPhone =
      current?.source === 'phone-sensor' ? current.steps : current?.phoneSensorSteps
    const phone =
      row.source === 'phone-sensor' ? Math.max(storedPhone ?? 0, row.steps) : storedPhone
    const health =
      row.source === 'health-connect'
        ? row.steps
        : current?.source === 'health-connect'
          ? current.steps
          : undefined

    // Keep enough of the phone measurement to handle a later downward Health Connect correction.
    const healthWins = health !== undefined && (phone === undefined || health >= phone)
    const source = healthWins ? 'health-connect' : 'phone-sensor'
    const steps = healthWins ? health : (phone ?? row.steps)
    const phoneSensorSteps = healthWins ? phone : undefined
    if (
      source === current?.source &&
      steps === current.steps &&
      phoneSensorSteps === current.phoneSensorSteps
    )
      return
    await upsertForDate('stepLogs', row.date, { date: row.date, steps, source, phoneSensorSteps })
  })
}
