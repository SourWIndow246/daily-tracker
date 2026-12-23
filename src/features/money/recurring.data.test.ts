import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { create, remove } from '@/core/repo'
import {
  addRecurring,
  createExpenseAndRecurring,
  editRecurring,
  runRecurringPosting,
  setRecurringActive,
} from './recurring.data'

beforeEach(async () => {
  await db.expenses.clear()
  await db.recurringExpenses.clear()
})

const live = () => db.expenses.filter((e) => e.deletedAt === null).toArray()

describe('runRecurringPosting', () => {
  it('posts once and is idempotent across runs and concurrent runs', async () => {
    const r = await addRecurring(
      { amount: 64900, category: 'Fun', note: 'Netflix', dayOfMonth: 5 },
      '2026-11-01',
    )
    await Promise.all([
      runRecurringPosting('2026-11-10'),
      runRecurringPosting('2026-11-10'),
      runRecurringPosting('2026-11-10'),
    ])
    await runRecurringPosting('2026-11-20')
    const rows = await live()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      date: '2026-11-05',
      amount: 64900,
      category: 'Fun',
      note: 'Netflix',
      recurringId: r.id,
      dirty: 1,
    })
  })

  it('waits for the posting day, then catches up after a month change', async () => {
    await addRecurring({ amount: 100, category: 'Bills', dayOfMonth: 20 }, '2026-11-01')
    await runRecurringPosting('2026-11-10')
    expect(await live()).toHaveLength(0)
    await runRecurringPosting('2026-11-20')
    expect(await live()).toHaveLength(1)
    await runRecurringPosting('2027-02-25')
    expect((await live()).map((e) => e.date).sort()).toEqual([
      '2026-11-20',
      '2026-12-20',
      '2027-01-20',
      '2027-02-20',
    ])
  })

  it('does not re-post a deleted expense that month', async () => {
    await addRecurring({ amount: 100, category: 'Bills', dayOfMonth: 1 }, '2026-11-01')
    await runRecurringPosting('2026-11-10')
    const [row] = await live()
    await remove('expenses', row?.id as string)
    await runRecurringPosting('2026-11-11')
    expect(await live()).toHaveLength(0)
    await runRecurringPosting('2026-12-02')
    expect(await live()).toHaveLength(1)
  })

  it('stops while paused and edits only change future posts', async () => {
    const r = await addRecurring({ amount: 100, category: 'Bills', dayOfMonth: 1 }, '2026-11-01')
    await runRecurringPosting('2026-11-10')
    await setRecurringActive(r, false)
    await runRecurringPosting('2026-12-10')
    expect(await live()).toHaveLength(1)
    await editRecurring(r.id, { amount: 250, category: 'Bills', dayOfMonth: 1 })
    await setRecurringActive(r, true, '2026-12-10')
    await runRecurringPosting('2026-12-10')
    const rows = (await live()).sort((a, b) => a.date.localeCompare(b.date))
    expect(rows.map((e) => e.amount)).toEqual([100, 250])
  })

  it('leaves the paused months empty when resumed, and keeps a start that is still ahead', async () => {
    const r = await addRecurring({ amount: 100, category: 'Bills', dayOfMonth: 5 }, '2026-08-05')
    await runRecurringPosting('2026-09-10')
    await setRecurringActive(r, false, '2026-09-12')
    await setRecurringActive(r, true, '2026-12-22')
    await runRecurringPosting('2026-12-22')
    expect((await live()).map((e) => e.date).sort()).toEqual([
      '2026-08-05',
      '2026-09-05',
      '2026-12-05',
    ])
    const later = await addRecurring({ amount: 1, category: 'Bills', dayOfMonth: 5 }, '2027-03-01')
    await setRecurringActive(later, true, '2026-12-22')
    expect((await db.recurringExpenses.get(later.id))?.startMonth).toBe('2027-03')
  })

  it('retires duplicates that arrive from another device, keeping the earliest', async () => {
    const r = await addRecurring({ amount: 100, category: 'Bills', dayOfMonth: 1 }, '2026-11-01')
    const base = { date: '2026-11-01', amount: 100, category: 'Bills', recurringId: r.id }
    const first = await create('expenses', base)
    await db.expenses.update(first.id, { createdAt: 1000 })
    const second = await create('expenses', base)
    await db.expenses.update(second.id, { createdAt: 2000 })
    const res = await runRecurringPosting('2026-11-10')
    expect(res.retired).toBe(1)
    expect((await live()).map((e) => e.id)).toEqual([first.id])
    const gone = await db.expenses.get(second.id)
    expect(gone?.deletedAt).not.toBeNull()
    expect(gone?.dirty).toBe(1)
    expect((await runRecurringPosting('2026-11-10')).retired).toBe(0)
  })

  it('caps catch-up at 12 months back', async () => {
    await addRecurring({ amount: 100, category: 'Bills', dayOfMonth: 1 }, '2020-01-01')
    await runRecurringPosting('2026-11-10')
    expect(await live()).toHaveLength(13)
  })
})

describe('createExpenseAndRecurring', () => {
  it('links the expense so the runner does not post a second one that month', async () => {
    const { expense, recurring } = await createExpenseAndRecurring(
      { date: '2026-11-12', amount: 120000, category: 'Bills', note: 'Rent' },
      12,
    )
    expect(expense.recurringId).toBe(recurring.id)
    expect(recurring).toMatchObject({ dayOfMonth: 12, startMonth: '2026-11', active: true })
    await runRecurringPosting('2026-11-20')
    expect(await live()).toHaveLength(1)
    await runRecurringPosting('2026-12-12')
    expect(await live()).toHaveLength(2)
  })
})
