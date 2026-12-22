import { describe, expect, it } from 'vitest'
import type { Task } from '@/core/types'
import { bucket, groupTasks, isClearable, resolveDue, shouldCompleteSwipe } from './logic'

const task = (over: Partial<Task>): Task =>
  ({
    id: 't',
    title: 'x',
    dueDate: null,
    priority: 2,
    doneAt: null,
    createdAt: 0,
    ...over,
  }) as Task

describe('bucket', () => {
  const today = '2026-03-10'
  it('puts past unfinished tasks in overdue (carry-over)', () => {
    expect(bucket(task({ dueDate: '2026-03-09' }), today)).toBe('overdue')
  })
  it('puts tasks due today in today', () => {
    expect(bucket(task({ dueDate: today }), today)).toBe('today')
  })
  it('puts future tasks in upcoming and undated in someday', () => {
    expect(bucket(task({ dueDate: '2026-03-11' }), today)).toBe('upcoming')
    expect(bucket(task({ dueDate: null }), today)).toBe('someday')
  })
  it('puts completed tasks in done regardless of date', () => {
    expect(bucket(task({ dueDate: '2026-03-01', doneAt: 5 }), today)).toBe('done')
  })
  it('re-buckets across midnight: today becomes overdue the next day', () => {
    const t = task({ dueDate: '2026-03-10' })
    expect(bucket(t, '2026-03-10')).toBe('today')
    expect(bucket(t, '2026-03-11')).toBe('overdue')
  })
})

describe('resolveDue', () => {
  it('maps quick choices to date keys', () => {
    expect(resolveDue('today', '', '2026-03-10')).toBe('2026-03-10')
    expect(resolveDue('tomorrow', '', '2026-03-31')).toBe('2026-04-01')
    expect(resolveDue('none', '', '2026-03-10')).toBeNull()
    expect(resolveDue('pick', '2026-05-02', '2026-03-10')).toBe('2026-05-02')
  })
  it('returns undefined for an unpicked date', () => {
    expect(resolveDue('pick', '', '2026-03-10')).toBeUndefined()
  })
})

describe('groupTasks held rows', () => {
  it('keeps a held task in the group it is leaving', () => {
    const t = { id: 'a', dueDate: '2026-03-04', doneAt: 5, priority: 2, createdAt: 1 } as Task
    expect(groupTasks([t], '2026-03-04').done).toHaveLength(1)
    const held = groupTasks([t], '2026-03-04', new Map([['a', 'today']]))
    expect(held.today).toEqual([t])
    expect(held.done).toEqual([])
  })
})

describe('groupTasks', () => {
  it('sorts by priority (3 first) then due date inside each bucket', () => {
    const today = '2026-03-10'
    const g = groupTasks(
      [
        task({ id: 'a', dueDate: '2026-03-12', priority: 1 }),
        task({ id: 'b', dueDate: '2026-03-11', priority: 1 }),
        task({ id: 'c', dueDate: '2026-03-13', priority: 3 }),
      ],
      today,
    )
    expect(g.upcoming.map((t) => t.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('isClearable', () => {
  const now = Date.UTC(2026, 2, 31)
  const day = 86_400_000
  it('is true for tasks done more than 30 days ago', () => {
    expect(isClearable(task({ doneAt: now - 31 * day }), now)).toBe(true)
  })
  it('is false for recent, undone tasks', () => {
    expect(isClearable(task({ doneAt: now - 29 * day }), now)).toBe(false)
    expect(isClearable(task({ doneAt: null }), now)).toBe(false)
  })
})

describe('shouldCompleteSwipe', () => {
  it('completes on distance alone', () => {
    expect(shouldCompleteSwipe(97, 0)).toBe(true)
    expect(shouldCompleteSwipe(96, 0)).toBe(false)
  })
  it('completes on a fast flick after a short drag', () => {
    expect(shouldCompleteSwipe(30, 501)).toBe(true)
    expect(shouldCompleteSwipe(30, 500)).toBe(false)
  })
  it('ignores a flick that barely moved or went left', () => {
    expect(shouldCompleteSwipe(24, 900)).toBe(false)
    expect(shouldCompleteSwipe(-80, 900)).toBe(false)
  })
})
