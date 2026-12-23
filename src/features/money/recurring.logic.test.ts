import { describe, expect, it } from 'vitest'
import {
  addMonths,
  catchUpCappedBefore,
  MAX_CATCHUP_MONTHS,
  dedupeRecurringPosts,
  monthlyRecurringTotal,
  nextPostingDate,
  ordinal,
  planPostings,
  postingDate,
  type PostedLike,
  type RecurringLike,
} from './recurring.logic'

const rec = (over: Partial<RecurringLike> = {}): RecurringLike => ({
  id: 'r1',
  amount: 64900,
  category: 'Fun',
  note: 'Netflix',
  dayOfMonth: 5,
  startMonth: '2026-01',
  active: true,
  ...over,
})
const post = (over: Partial<PostedLike> & { date: string }): PostedLike => ({
  id: `e-${over.date}`,
  createdAt: 1,
  recurringId: 'r1',
  deletedAt: null,
  ...over,
})

describe('dates', () => {
  it('clamps to the last day of short months and leap Februaries', () => {
    expect(postingDate('2026-02', 31)).toBe('2026-02-28')
    expect(postingDate('2028-02', 30)).toBe('2028-02-29')
    expect(postingDate('2026-04', 31)).toBe('2026-04-30')
    expect(postingDate('2026-03', 31)).toBe('2026-03-31')
  })
  it('adds months across years', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
  })
  it('formats ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '31st',
    ])
  })
})

describe('planPostings', () => {
  it('posts this month once the day has arrived, not before', () => {
    expect(planPostings([rec({ startMonth: '2026-11' })], [], '2026-11-04')).toEqual([])
    expect(planPostings([rec({ startMonth: '2026-11' })], [], '2026-11-05')).toEqual([
      { recurringId: 'r1', month: '2026-11', date: '2026-11-05' },
    ])
  })
  it('is idempotent: nothing more once the rows exist', () => {
    const plan = planPostings([rec({ startMonth: '2026-11' })], [], '2026-11-20')
    const rows = plan.map((p) => post({ date: p.date }))
    expect(planPostings([rec({ startMonth: '2026-11' })], rows, '2026-11-20')).toEqual([])
  })
  it('keeps a deleted posted expense deleted', () => {
    const rows = [post({ date: '2026-11-05', deletedAt: 99 })]
    expect(planPostings([rec({ startMonth: '2026-11' })], rows, '2026-11-20')).toEqual([])
  })
  it('catches up every missed month, starting at startMonth', () => {
    const out = planPostings([rec({ startMonth: '2026-08' })], [], '2026-11-06')
    expect(out.map((p) => p.date)).toEqual(['2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'])
  })
  it('catches up after the last posted month and across a year end', () => {
    const rows = [post({ date: '2026-10-05' })]
    const out = planPostings([rec({ startMonth: '2026-01' })], rows, '2027-01-10')
    expect(out.map((p) => p.date)).toEqual(['2026-11-05', '2026-12-05', '2027-01-05'])
  })
  it('does not backfill months before the last posted one', () => {
    const rows = [post({ date: '2026-10-05' })]
    expect(planPostings([rec({ startMonth: '2026-01' })], rows, '2026-10-20')).toEqual([])
  })
  it('does not post before startMonth', () => {
    expect(planPostings([rec({ startMonth: '2026-12' })], [], '2026-11-30')).toEqual([])
  })
  it('clamps month-end days', () => {
    const r = rec({ dayOfMonth: 31, startMonth: '2026-01' })
    const out = planPostings([r], [], '2026-04-30').map((p) => p.date)
    expect(out).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  })
  it('waits for the clamped day in a short month', () => {
    const r = rec({ dayOfMonth: 31, startMonth: '2026-02' })
    expect(planPostings([r], [], '2026-02-27')).toEqual([])
    expect(planPostings([r], [], '2026-02-28')).toHaveLength(1)
  })
  it('handles leap years', () => {
    const r = rec({ dayOfMonth: 29, startMonth: '2028-02' })
    expect(planPostings([r], [], '2028-02-29').map((p) => p.date)).toEqual(['2028-02-29'])
    const r2 = rec({ dayOfMonth: 29, startMonth: '2027-02' })
    expect(planPostings([r2], [], '2027-03-01').map((p) => p.date)).toEqual(['2027-02-28'])
  })
  it('skips paused and deleted recurrings', () => {
    expect(planPostings([rec({ active: false })], [], '2026-11-20')).toEqual([])
    expect(planPostings([rec({ deletedAt: 5 })], [], '2026-11-20')).toEqual([])
  })
  it('after a pause, resumes from the month after the last post, once per month', () => {
    const rows = [post({ date: '2026-08-05' })]
    const out = planPostings([rec()], rows, '2026-10-06').map((p) => p.date)
    expect(out).toEqual(['2026-09-05', '2026-10-05'])
  })
  it('ignores other recurrings and plain expenses', () => {
    const rows = [
      post({ date: '2026-11-05', recurringId: 'other' }),
      post({ date: '2026-11-05', recurringId: undefined, id: 'x' }),
    ]
    expect(planPostings([rec({ startMonth: '2026-11' })], rows, '2026-11-20')).toHaveLength(1)
  })
  it('plans several recurrings independently', () => {
    const a = rec({ id: 'a', startMonth: '2026-11', dayOfMonth: 10 })
    const b = rec({ id: 'b', startMonth: '2026-11', dayOfMonth: 1 })
    expect(planPostings([a, b], [], '2026-11-15').map((p) => p.recurringId)).toEqual(['b', 'a'])
  })
})

describe('catch-up cap', () => {
  it('posts at most the last 12 months plus the current one', () => {
    const out = planPostings([rec({ startMonth: '2020-01' })], [], '2026-11-06')
    expect(out).toHaveLength(MAX_CATCHUP_MONTHS + 1)
    expect(out[0]?.date).toBe('2025-11-05')
    expect(out.at(-1)?.date).toBe('2026-11-05')
  })
  it('notes the cap only when nothing older was ever posted', () => {
    const r = rec({ startMonth: '2020-01' })
    expect(catchUpCappedBefore(r, [], '2026-11-06')).toBe('2025-11')
    expect(catchUpCappedBefore(r, [post({ date: '2025-03-05' })], '2026-11-06')).toBeNull()
    expect(catchUpCappedBefore(rec({ startMonth: '2026-01' }), [], '2026-11-06')).toBeNull()
  })
})

describe('dedupeRecurringPosts', () => {
  it('keeps the earliest-created and drops the rest', () => {
    const rows = [
      post({ id: 'late', date: '2026-11-05', createdAt: 30 }),
      post({ id: 'first', date: '2026-11-05', createdAt: 10 }),
      post({ id: 'mid', date: '2026-11-05', createdAt: 20 }),
    ]
    expect(dedupeRecurringPosts(rows).sort()).toEqual(['late', 'mid'])
  })
  it('breaks ties by id and leaves other months, recurrings, deleted and plain rows alone', () => {
    const rows = [
      post({ id: 'b', date: '2026-11-05', createdAt: 10 }),
      post({ id: 'a', date: '2026-11-05', createdAt: 10 }),
      post({ id: 'c', date: '2026-12-05', createdAt: 10 }),
      post({ id: 'd', date: '2026-11-05', createdAt: 5, recurringId: 'r2' }),
      post({ id: 'gone', date: '2026-11-05', createdAt: 1, deletedAt: 30 }),
      post({ id: 'plain', date: '2026-11-05', recurringId: undefined }),
    ]
    expect(dedupeRecurringPosts(rows)).toEqual(['b'])
  })
  it('does not treat a deleted row as the survivor', () => {
    const rows = [
      post({ id: 'gone', date: '2026-11-05', createdAt: 1, deletedAt: 3 }),
      post({ id: 'live', date: '2026-11-05', createdAt: 2 }),
    ]
    expect(dedupeRecurringPosts(rows)).toEqual([])
  })
  it('drops a month posted by a device that had not heard of its deletion yet', () => {
    const rows = [
      post({ id: 'gone', date: '2026-11-05', createdAt: 1, deletedAt: 3 }),
      post({ id: 'again', date: '2026-11-05', createdAt: 4 }),
      post({ id: 'other', date: '2026-12-05', createdAt: 4 }),
    ]
    expect(dedupeRecurringPosts(rows)).toEqual(['again'])
  })
})

describe('two devices', () => {
  it('both post, sync merges, dedupe leaves one and the planner stays quiet', () => {
    const r = rec({ startMonth: '2026-11' })
    const planA = planPostings([r], [], '2026-11-06')
    const planB = planPostings([r], [], '2026-11-06')
    expect(planA).toEqual(planB)
    const rows = [
      post({ id: 'A', date: planA[0]?.date as string, createdAt: 100 }),
      post({ id: 'B', date: planB[0]?.date as string, createdAt: 101 }),
    ]
    const drop = dedupeRecurringPosts(rows)
    expect(drop).toEqual(['B'])
    const after = rows.map((e) => (drop.includes(e.id) ? { ...e, deletedAt: 200 } : e))
    expect(planPostings([r], after, '2026-11-06')).toEqual([])
    expect(dedupeRecurringPosts(after)).toEqual([])
  })
})

describe('totals and next date', () => {
  it('sums active recurrings only', () => {
    const list = [rec({ amount: 100 }), rec({ amount: 250, active: false }), rec({ amount: 50 })]
    expect(monthlyRecurringTotal(list)).toBe(150)
  })
  it('finds the next posting date', () => {
    const r = rec({ dayOfMonth: 5, startMonth: '2026-01' })
    expect(nextPostingDate(r, '2026-11-03')).toBe('2026-11-05')
    expect(nextPostingDate(r, '2026-11-05')).toBe('2026-11-05')
    expect(nextPostingDate(r, '2026-11-06')).toBe('2026-12-05')
    expect(nextPostingDate(r, '2026-12-20')).toBe('2027-01-05')
  })
  it('skips a month that is already posted, even once deleted', () => {
    const r = rec({ dayOfMonth: 5, startMonth: '2026-01' })
    const rows = [post({ date: '2026-11-05', deletedAt: 1 })]
    expect(nextPostingDate(r, '2026-11-03', rows)).toBe('2026-12-05')
  })
  it('respects startMonth, clamping and pause', () => {
    expect(nextPostingDate(rec({ startMonth: '2027-02', dayOfMonth: 31 }), '2026-11-03')).toBe(
      '2027-02-28',
    )
    expect(nextPostingDate(rec({ active: false }), '2026-11-03')).toBeNull()
  })
})
