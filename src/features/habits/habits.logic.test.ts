import { describe, expect, it } from 'vitest'
import type { Habit, HabitLog } from '@/core/types'
import { addDays, toKey } from '@/core/dates'
import {
  bestStreak,
  completionRate,
  currentStreak,
  isDueOn,
  recentDays,
  streakUnit,
  suggestIcon,
  weekProgress,
  weekProgressText,
} from './habits.logic'

const CREATED = new Date(2026, 0, 1).getTime()

function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    userId: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    deletedAt: null,
    dirty: 0,
    name: 'Read',
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    ...over,
  }
}

let n = 0
function log(date: string, over: Partial<HabitLog> = {}): HabitLog {
  n += 1
  return {
    id: `l${n}`,
    userId: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    deletedAt: null,
    dirty: 0,
    habitId: 'h1',
    date,
    done: true,
    ...over,
  }
}
const logs = (...dates: string[]) => dates.map((d) => log(d))

// 2026-03-04 is a Wednesday.
const WED = '2026-03-04'
const weekly = (timesPerWeek: number) => habit({ schedule: { kind: 'weekly', timesPerWeek } })

describe('currentStreak (daily)', () => {
  it('is 0 with no logs', () => {
    expect(currentStreak(habit(), [], WED, 1)).toBe(0)
  })
  it('counts consecutive days ending today', () => {
    expect(currentStreak(habit(), logs('2026-03-02', '2026-03-03', WED), WED, 1)).toBe(3)
  })
  it('does not break when today is not yet done', () => {
    expect(currentStreak(habit(), logs('2026-03-02', '2026-03-03'), WED, 1)).toBe(2)
  })
  it('is 0 when the last done day was two days ago', () => {
    expect(currentStreak(habit(), logs('2026-03-02'), WED, 1)).toBe(0)
  })
  it('stops at a gap', () => {
    expect(currentStreak(habit(), logs('2026-03-01', '2026-03-03', WED), WED, 1)).toBe(2)
  })
  it('ignores not-done, soft-deleted and other-habit logs', () => {
    const l = [
      log('2026-03-03', { done: false }),
      log(WED, { deletedAt: 5 }),
      log(WED, { habitId: 'other' }),
    ]
    expect(currentStreak(habit(), l, WED, 1)).toBe(0)
  })
  it('counts duplicate logs for one day once', () => {
    expect(currentStreak(habit(), logs(WED, WED), WED, 1)).toBe(1)
  })
})

describe('currentStreak (weekly)', () => {
  // Weeks (Mon start): Feb 23, Mar 2 (current). 2x per week.
  it('counts consecutive weeks that meet the target', () => {
    const l = logs('2026-02-23', '2026-02-25', '2026-03-02', '2026-03-03')
    expect(currentStreak(weekly(2), l, WED, 1)).toBe(2)
  })
  it('keeps the streak alive while the current week is still short', () => {
    const l = logs('2026-02-23', '2026-02-25', '2026-03-02')
    expect(currentStreak(weekly(2), l, WED, 1)).toBe(1)
  })
  it('breaks when the previous week missed the target', () => {
    const l = logs('2026-02-23', '2026-03-02', '2026-03-03')
    expect(currentStreak(weekly(2), l, WED, 1)).toBe(1)
  })
  it('respects weekStartsOn (Sunday start puts Sun Mar 1 in the current week)', () => {
    const l = logs('2026-03-01', '2026-03-03')
    expect(currentStreak(weekly(2), l, WED, 0)).toBe(1)
    expect(currentStreak(weekly(2), l, WED, 1)).toBe(0)
  })
})

describe('bestStreak', () => {
  it('is 0 with no logs', () => {
    expect(bestStreak(habit(), [], 1)).toBe(0)
  })
  it('finds the longest daily run, not the latest', () => {
    const l = logs('2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05', '2026-01-06')
    expect(bestStreak(habit(), l, 1)).toBe(3)
  })
  it('finds the longest weekly run', () => {
    const l = logs(
      '2026-01-05',
      '2026-01-06',
      '2026-01-12',
      '2026-01-13',
      '2026-01-19',
      '2026-01-26',
      '2026-01-27',
    )
    expect(bestStreak(weekly(2), l, 1)).toBe(2)
  })
})

describe('completionRate', () => {
  it('is done days over days in range (daily)', () => {
    const l = logs('2026-03-01', '2026-03-03')
    expect(completionRate(habit(), l, '2026-03-01', '2026-03-04')).toBe(0.5)
  })
  it('ignores days before the habit existed', () => {
    const h = habit({ createdAt: new Date(2026, 2, 3).getTime() })
    const l = logs('2026-03-03', '2026-03-04')
    expect(completionRate(h, l, '2026-03-01', '2026-03-04')).toBe(1)
  })
  it('is null, not 0, when the range ends before creation or is empty', () => {
    expect(completionRate(habit(), [], '2025-01-01', '2025-01-10')).toBeNull()
    expect(completionRate(habit(), [], '2026-03-05', '2026-03-01')).toBeNull()
  })
  it('weekly: a week only partly in the range, or still running, does not lower it', () => {
    // Three a week, every week, from Monday 2 February to Tuesday 10 March.
    const l = logs(
      ...['2026-02-02', '2026-02-09', '2026-02-16', '2026-02-23', '2026-03-02'].flatMap((w) => [
        w,
        addDays(w, 2),
        addDays(w, 4),
      ]),
      '2026-03-09',
    )
    expect(completionRate(weekly(3), l, '2026-03-04', '2026-03-10')).toBe(1)
    expect(completionRate(weekly(3), l, '2026-02-09', '2026-03-10')).toBe(1)
    expect(completionRate(weekly(3), l, '2026-03-10', '2026-03-10')).toBeNull()
  })
  it('weekly: counts done days against the weekly target, capped per week', () => {
    // Range = exactly one Mon-Sun week, target 4, 2 done -> 0.5; extra done are capped.
    const l = logs('2026-03-02', '2026-03-03')
    expect(completionRate(weekly(4), l, '2026-03-02', '2026-03-08')).toBe(0.5)
    const many = logs('2026-03-02', '2026-03-03', '2026-03-04')
    expect(completionRate(weekly(2), many, '2026-03-02', '2026-03-08')).toBe(1)
  })
})

describe('isDueOn', () => {
  it('daily habits are due every day', () => {
    expect(isDueOn(habit(), WED, [])).toBe(true)
  })
  it('archived habits are never due', () => {
    expect(isDueOn(habit({ archived: true }), WED, [])).toBe(false)
  })
  it('weekly habits are due until the target is met', () => {
    expect(isDueOn(weekly(2), WED, logs('2026-03-02'))).toBe(true)
    expect(isDueOn(weekly(2), WED, logs('2026-03-02', '2026-03-03'))).toBe(false)
  })
  it('weekly habits stay visible on a day that is done', () => {
    expect(isDueOn(weekly(1), WED, logs(WED))).toBe(true)
  })
  it('is not due before the habit existed, unless that day has a done log', () => {
    const h = habit({ createdAt: new Date(2026, 2, 4).getTime() })
    expect(isDueOn(h, '2026-03-03', [])).toBe(false)
    expect(isDueOn(h, '2026-03-03', logs('2026-03-03'))).toBe(true)
  })
})

describe('streakUnit', () => {
  it('is days for daily and weeks for weekly', () => {
    expect(streakUnit(habit())).toBe('day')
    expect(streakUnit(weekly(3))).toBe('week')
  })
})

describe('toKey sanity', () => {
  it('createdAt maps to local date', () => {
    expect(toKey(new Date(CREATED))).toBe('2026-01-01')
  })
})

describe('recentDays', () => {
  it('returns the last n days oldest first, flagging the done ones', () => {
    const logs = [log('2026-03-09'), log('2026-03-07'), log('2026-03-05', { done: false })]
    const days = recentDays('h1', logs, '2026-03-09', 7)
    expect(days.map((d) => d.date)).toEqual([
      '2026-03-03',
      '2026-03-04',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
    ])
    expect(days.filter((d) => d.done).map((d) => d.date)).toEqual(['2026-03-07', '2026-03-09'])
  })

  it('ignores other habits and soft-deleted logs', () => {
    const logs = [log('2026-03-09', { habitId: 'other' }), log('2026-03-08', { deletedAt: 1 })]
    expect(recentDays('h1', logs, '2026-03-09', 3).every((d) => !d.done)).toBe(true)
  })
})

describe('suggestIcon', () => {
  it('matches keywords in the name', () => {
    expect(suggestIcon('Read for 20 minutes')).toBe('BookOpen')
    expect(suggestIcon('Morning RUN')).toBe('Footprints')
    expect(suggestIcon('Drink water')).toBe('Droplets')
    expect(suggestIcon('Gym')).toBe('Dumbbell')
  })

  it('returns undefined when nothing matches', () => {
    expect(suggestIcon('Zzz qqq')).toBeUndefined()
    expect(suggestIcon('')).toBeUndefined()
  })
})

describe('weekProgress', () => {
  it('counts distinct done days in the week of the date (Monday start)', () => {
    // Sun 2026-03-01 belongs to the previous week when weeks start on Monday.
    const l = logs('2026-03-01', '2026-03-02', '2026-03-04', '2026-03-04')
    const p = weekProgress(weekly(2), l, WED, 1)
    expect(p).toEqual({ count: 2, target: 2, met: true, doneToday: true, neutral: false })
    expect(weekProgressText(p)).toBe('2 of 2 this week')
  })
  it('respects a Sunday week start', () => {
    const l = logs('2026-03-01', '2026-03-02')
    expect(weekProgress(weekly(3), l, WED, 0).count).toBe(2)
    expect(weekProgress(weekly(3), l, WED, 1).count).toBe(1)
  })
  it('ignores not-done and soft-deleted logs, and caps the text at the target', () => {
    const l = [log('2026-03-02', { done: false }), log('2026-03-03', { deletedAt: 5 })]
    expect(weekProgress(weekly(1), l, WED, 1)).toMatchObject({ count: 0, met: false })
    const over = weekProgress(weekly(1), logs('2026-03-02', '2026-03-03'), WED, 1)
    expect(weekProgressText(over)).toBe('1 of 1 this week')
  })
  it('a met weekly habit is not due on a later undone day', () => {
    expect(isDueOn(weekly(1), '2026-03-05', logs('2026-03-02'))).toBe(false)
  })
})
