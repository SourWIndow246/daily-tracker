import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { create, remove, restore } from '@/core/repo'
import { addBadHabit, saveBadHabit, setClean } from './badHabits.data'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const live = () => db.badHabitLogs.filter((l) => l.deletedAt === null).toArray()

describe('addBadHabit and saveBadHabit', () => {
  it('appends at the end, trims, and leaves out an empty note', async () => {
    const a = await addBadHabit({ name: '  Doomscrolling ', note: '  ' }, [])
    expect(a).toMatchObject({ name: 'Doomscrolling', archived: false, order: 0 })
    expect(a).not.toHaveProperty('note')
    const b = await addBadHabit({ name: 'Snacking', note: 'sleep' }, [a])
    expect(b).toMatchObject({ order: 1, note: 'sleep' })
  })
  it('rejects a blank name', async () => {
    await expect(addBadHabit({ name: '   ', note: '' }, [])).rejects.toThrow()
  })
  it('edits and really clears a note', async () => {
    const h = await addBadHabit({ name: 'Snacking', note: 'sleep' }, [])
    await saveBadHabit(h, { name: 'Late snacking', note: '' })
    const saved = await db.badHabits.get(h.id)
    expect(saved?.name).toBe('Late snacking')
    expect(saved).not.toHaveProperty('note')
    expect(saved?.dirty).toBe(1)
  })
})

describe('setClean', () => {
  it('creates one log, then flips it instead of adding another', async () => {
    const h = await addBadHabit({ name: 'x', note: '' }, [])
    await setClean(h.id, '2026-03-10', true, [])
    expect(await live()).toHaveLength(1)
    await setClean(h.id, '2026-03-10', false, await live())
    const rows = await live()
    expect(rows).toHaveLength(1)
    expect(rows[0]?.clean).toBe(false)
    await setClean(h.id, '2026-03-10', true, rows)
    expect((await live())[0]?.clean).toBe(true)
  })
  it('does not create a row to say "not clean" for a day never logged', async () => {
    const h = await addBadHabit({ name: 'x', note: '' }, [])
    await setClean(h.id, '2026-03-10', false, [])
    expect(await live()).toHaveLength(0)
  })
  it('brings duplicate logs to the same value', async () => {
    const h = await addBadHabit({ name: 'x', note: '' }, [])
    await create('badHabitLogs', { badHabitId: h.id, date: '2026-03-10', clean: true })
    await create('badHabitLogs', { badHabitId: h.id, date: '2026-03-10', clean: true })
    await setClean(h.id, '2026-03-10', false, await live())
    expect((await live()).map((l) => l.clean)).toEqual([false, false])
  })
  it('ignores a second tap while the first write is running', async () => {
    const h = await addBadHabit({ name: 'x', note: '' }, [])
    await Promise.all([
      setClean(h.id, '2026-03-10', true, []),
      setClean(h.id, '2026-03-10', true, []),
    ])
    expect(await live()).toHaveLength(1)
  })
  it('keeps one habit apart from another', async () => {
    const a = await addBadHabit({ name: 'a', note: '' }, [])
    const b = await addBadHabit({ name: 'b', note: '' }, [a])
    await setClean(a.id, '2026-03-10', true, [])
    await setClean(b.id, '2026-03-10', true, await live())
    expect(await live()).toHaveLength(2)
  })
})

describe('delete and undo', () => {
  it('soft-deletes a habit and brings it back with the same id and its logs', async () => {
    const h = await addBadHabit({ name: 'x', note: '' }, [])
    await setClean(h.id, '2026-03-10', true, [])
    await remove('badHabits', h.id)
    expect((await db.badHabits.get(h.id))?.deletedAt).not.toBeNull()
    await restore('badHabits', h.id)
    expect((await db.badHabits.get(h.id))?.deletedAt).toBeNull()
    expect(await live()).toHaveLength(1)
  })
})
