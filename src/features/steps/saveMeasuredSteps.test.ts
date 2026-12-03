import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { upsertForDate } from '@/core/repo'
import { saveMeasuredSteps } from './saveMeasuredSteps'

const date = '2026-12-02'
const phone = (steps: number) => saveMeasuredSteps({ date, steps, source: 'phone-sensor' })
const health = (steps: number) => saveMeasuredSteps({ date, steps, source: 'health-connect' })

describe('phone step totals', () => {
  beforeEach(async () => {
    await db.stepLogs.clear()
  })
  it('keeps one daily measurement across retries and overlapping imports', async () => {
    await Promise.all([phone(120), health(100)])
    await phone(120)
    expect(await db.stepLogs.count()).toBe(1)
    expect((await db.stepLogs.toArray())[0]).toMatchObject({ steps: 120, source: 'phone-sensor' })
    await health(160)
    await phone(140)
    expect((await db.stepLogs.toArray())[0]).toMatchObject({ steps: 160, source: 'health-connect' })
  })
  it('keeps the phone floor when a Health Connect total is corrected', async () => {
    await phone(100)
    await health(160)
    await phone(120)
    await phone(110)
    await health(135)
    expect((await db.stepLogs.toArray())[0]).toMatchObject({
      steps: 135,
      source: 'health-connect',
      phoneSensorSteps: 120,
    })
    await health(95)
    expect((await db.stepLogs.toArray())[0]).toMatchObject({ steps: 120, source: 'phone-sensor' })
    await health(95)
    expect(await db.stepLogs.count()).toBe(1)
  })
  it('reduces a Health Connect-only total after a correction', async () => {
    await health(160)
    await health(95)
    expect((await db.stepLogs.toArray())[0]).toMatchObject({ steps: 95, source: 'health-connect' })
  })
  it('preserves manual totals', async () => {
    await upsertForDate('stepLogs', date, { date, steps: 40, source: 'manual' })
    await phone(100)
    await health(120)
    expect((await db.stepLogs.toArray())[0]?.steps).toBe(40)
  })
})
