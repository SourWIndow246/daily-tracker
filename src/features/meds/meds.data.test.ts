import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { addMed, moveMed, saveMed, setTaken } from './meds.data'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const input = (
  over: Partial<{ name: string; dose: string; times: string[]; note: string }> = {},
) => ({
  name: 'Vitamin D',
  dose: '',
  times: ['09:00'],
  note: '',
  ...over,
})
const live = () => db.medLogs.filter((l) => l.deletedAt === null).toArray()

describe('addMed and saveMed', () => {
  it('appends at the end, trims, sorts times and leaves out empty optionals', async () => {
    const a = await addMed(input({ name: '  Iron ', times: ['21:00', '09:00'] }), [])
    expect(a).toMatchObject({ name: 'Iron', times: ['09:00', '21:00'], order: 0, archived: false })
    expect(a).not.toHaveProperty('dose')
    expect(a).not.toHaveProperty('note')
    const b = await addMed(input({ dose: '500 mg' }), [a])
    expect(b).toMatchObject({ order: 1, dose: '500 mg' })
  })

  it('rejects a blank name', async () => {
    await expect(addMed(input({ name: '  ' }), [])).rejects.toThrow()
  })

  it('moves logs with their time of day when the times change, and keeps removed ones', async () => {
    const m = await addMed(input({ times: ['08:00', '20:00'] }), [])
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 0, taken: true })
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 1, taken: true })
    await saveMed(m, input({ times: ['07:00', '08:00'] }), await live())
    const logs = await live()
    expect(logs).toHaveLength(2) // history is never deleted
    // 08:00 is now slot 1; the replaced 20:00 hands its log to the new 07:00 (same count)
    expect(logs.map((l) => l.slot).sort()).toEqual([0, 1])
    expect((await db.medications.get(m.id))?.times).toEqual(['07:00', '08:00'])
  })

  it('keeps a log when a dose time is edited and the count is unchanged', async () => {
    const m = await addMed(input({ times: ['09:00'] }), [])
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 0, taken: true })
    await saveMed(m, input({ times: ['09:30'] }), await live())
    expect(await live()).toEqual([expect.objectContaining({ slot: 0, taken: true })])
  })

  it('follows an edited time that sorts to another position', async () => {
    const m = await addMed(input({ times: ['08:00', '20:00'] }), [])
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 0, taken: true })
    await saveMed(m, input({ times: ['21:00', '20:00'] }), await live())
    const logs = await live()
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ slot: 1, taken: true }) // 08:00 became 21:00, now slot 1
  })

  it('keeps a removed time\'s log but never lets it count for another dose', async () => {
    const m = await addMed(input({ times: ['08:00', '14:00', '20:00'] }), [])
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 1, taken: true })
    await saveMed(m, input({ times: ['08:00', '20:00'] }), await live())
    const logs = await live()
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ slot: 1, taken: false })
  })

  it('keeps a log past the end of a shorter schedule', async () => {
    const m = await addMed(input({ times: ['08:00', '20:00'] }), [])
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 1, taken: true })
    await saveMed(m, input({ times: ['08:00'] }), await live())
    expect(await live()).toEqual([expect.objectContaining({ slot: 1, taken: true })])
  })

  it('really clears a dose and note', async () => {
    const m = await addMed(input({ dose: '1 tab', note: 'with food' }), [])
    await saveMed(m, input(), [])
    const saved = await db.medications.get(m.id)
    expect(saved).not.toHaveProperty('dose')
    expect(saved).not.toHaveProperty('note')
  })
})

describe('setTaken', () => {
  it('keeps one row per medicine, date and slot and toggles it', async () => {
    const m = await addMed(input({ times: ['08:00', '20:00'] }), [])
    await setTaken(m.id, '2026-03-10', 0, true, [])
    await setTaken(m.id, '2026-03-10', 0, false, await live())
    await setTaken(m.id, '2026-03-10', 0, true, await live())
    await setTaken(m.id, '2026-03-10', 1, true, await live())
    const logs = await live()
    expect(logs).toHaveLength(2)
    expect(logs.find((l) => l.slot === 0)?.taken).toBe(true)
  })

  it('ignores a rapid double tap and brings twins to one value', async () => {
    const m = await addMed(input(), [])
    await Promise.all([
      setTaken(m.id, '2026-03-10', 0, true, []),
      setTaken(m.id, '2026-03-10', 0, true, []),
    ])
    expect(await live()).toHaveLength(1)
    await create('medLogs', { medicationId: m.id, date: '2026-03-10', slot: 0, taken: true })
    await setTaken(m.id, '2026-03-10', 0, false, await live())
    expect((await live()).every((l) => !l.taken)).toBe(true)
  })

  it('does not create a log when un-ticking nothing', async () => {
    const m = await addMed(input(), [])
    await setTaken(m.id, '2026-03-10', 0, false, [])
    expect(await live()).toHaveLength(0)
  })
})

describe('moveMed', () => {
  it('swaps neighbours by renumbering order', async () => {
    const a = await addMed(input({ name: 'A' }), [])
    const b = await addMed(input({ name: 'B' }), [a])
    await moveMed([a, b], 1, -1)
    expect((await db.medications.get(b.id))?.order).toBe(0)
    expect((await db.medications.get(a.id))?.order).toBe(1)
  })
})
