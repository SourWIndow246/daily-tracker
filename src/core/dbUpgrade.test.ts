import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { TrackerDB, db } from './db'

describe('database upgrade v4 to v5', () => {
  afterEach(async () => {
    if (!db.isOpen()) await db.open()
  })

  it('adds the new tables and keeps every existing row', async () => {
    db.close()
    await Dexie.delete('daily-tracker')
    const base = 'id, updatedAt, dirty, deletedAt'
    const old = new Dexie('daily-tracker')
    old.version(4).stores({
      habits: base,
      habitLogs: `${base}, date, [habitId+date]`,
      moodLogs: `${base}, date`,
      sleepLogs: `${base}, date`,
      waterLogs: `${base}, date`,
      workouts: `${base}, date`,
      expenses: `${base}, date`,
      budgets: base,
      tasks: base,
      journal: `${base}, date`,
      weightLogs: `${base}, date`,
      periodLogs: `${base}, date`,
      badHabits: base,
      badHabitLogs: `${base}, date, badHabitId, [badHabitId+date]`,
      meta: 'key',
    })
    await old.open()
    const row = { userId: null, createdAt: 1, updatedAt: 1, deletedAt: null, dirty: 1 as const }
    await old
      .table('expenses')
      .add({ ...row, id: 'e1', date: '2026-03-01', amount: 500, category: 'Food' })
    await old
      .table('habitLogs')
      .add({ ...row, id: 'l1', habitId: 'h', date: '2026-03-01', done: true })
    old.close()

    const upgraded = new TrackerDB()
    await upgraded.open()
    expect(upgraded.verno).toBe(7)
    const names = upgraded.tables.map((t) => t.name)
    for (const t of [
      'pauses',
      'stepLogs',
      'medications',
      'medLogs',
      'focusSessions',
      'recurringExpenses',
      'incomes',
      'naps',
    ]) {
      expect(names).toContain(t)
    }
    expect(await upgraded.expenses.get('e1')).toMatchObject({ amount: 500, category: 'Food' })
    expect(await upgraded.habitLogs.get('l1')).toMatchObject({ done: true })

    // The new indexes work, including recurringId on the re-declared expenses store.
    await upgraded.expenses.add({
      ...row,
      id: 'e2',
      date: '2026-03-02',
      amount: 1,
      category: 'Rent',
      recurringId: 'r1',
    })
    expect(await upgraded.expenses.where('recurringId').equals('r1').count()).toBe(1)
    await upgraded.medLogs.add({
      ...row,
      id: 'm1',
      medicationId: 'med',
      date: '2026-03-01',
      slot: 0,
      taken: true,
    })
    expect(
      await upgraded.medLogs.where('[medicationId+date]').equals(['med', '2026-03-01']).count(),
    ).toBe(1)
    await upgraded.focusSessions.add({
      ...row,
      id: 'f1',
      date: '2026-03-01',
      startedAt: 1,
      minutes: 25,
      taskId: 't',
    })
    expect(await upgraded.focusSessions.where('taskId').equals('t').count()).toBe(1)
    upgraded.close()
    await db.open()
  })
})
