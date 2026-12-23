import { describe, expect, it } from 'vitest'
import type { Habit, HabitLog } from '@/core/types'
import {
  bestStreak,
  completionRate,
  currentStreak,
  isDueOn,
  recentDays,
  weekProgress,
} from './habits.logic'
import {
  activeDaysInWeek,
  isPausedOn,
  isRestLog,
  isRestWeekday,
  neutralDaysIn,
  neutralFor,
  pauseOn,
  pausedDaysIn,
  restDaysOf,
  restReason,
  scaledTarget,
  skippedDates,
  weekTarget,
  weekdayOf,
  type PauseSpan,
} from './habits.rest'

const CREATED = new Date(2026, 0, 1).getTime()

// 2026-03-01 is a Sunday; the week Mon 02 .. Sun 08 holds Wed 04.
const SUN1 = '2026-03-01'
const MON2 = '2026-03-02'
const TUE3 = '2026-03-03'
const WED4 = '2026-03-04'
const SAT7 = '2026-03-07'
const SUN8 = '2026-03-08'

function habit(over: Partial<Habit> & { restDays?: number[] } = {}): Habit {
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
  } as Habit
}
const weekly = (timesPerWeek: number, restDays?: number[]) =>
  habit({ schedule: { kind: 'weekly', timesPerWeek }, restDays })

let n = 0
function log(date: string, over: Partial<HabitLog> & { skipped?: boolean } = {}): HabitLog {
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
  } as HabitLog
}
const done = (...dates: string[]) => dates.map((d) => log(d))
const rest = (date: string) => log(date, { done: false, skipped: true })
const pause = (from: string, until: string | null): PauseSpan => ({ from, until })

const SUNDAY = 0
const SATURDAY = 6

describe('pause lookups', () => {
  it('covers every day of a bounded pause, ends included', () => {
    const p = [pause(MON2, WED4)]
    expect(isPausedOn(p, SUN1)).toBe(false)
    expect(isPausedOn(p, MON2)).toBe(true)
    expect(isPausedOn(p, WED4)).toBe(true)
    expect(isPausedOn(p, '2026-03-05')).toBe(false)
  })
  it('an open pause runs on forever', () => {
    expect(isPausedOn([pause(MON2, null)], '2030-01-01')).toBe(true)
    expect(isPausedOn([pause(MON2, null)], SUN1)).toBe(false)
  })
  it('ignores deleted pauses', () => {
    expect(isPausedOn([{ from: MON2, until: null, deletedAt: 5 }], WED4)).toBe(false)
  })
  it('pauseOn prefers the open pause when several overlap', () => {
    const p = [pause(MON2, WED4), pause(TUE3, null)]
    expect(pauseOn(p, TUE3)?.until).toBeNull()
    expect(pauseOn(p, SUN1)).toBeNull()
  })
  it('pausedDaysIn clamps open pauses to the window', () => {
    const days = pausedDaysIn([pause(SAT7, null)], MON2, SUN8)
    expect([...days]).toEqual([SAT7, SUN8])
  })
})

describe('rest weekdays and rest logs', () => {
  it('weekdayOf reads the local weekday', () => {
    expect(weekdayOf(SUN1)).toBe(0)
    expect(weekdayOf(WED4)).toBe(3)
  })
  it('rest weekdays apply to daily habits only', () => {
    expect(isRestWeekday(habit({ restDays: [SUNDAY] }), SUN1)).toBe(true)
    expect(isRestWeekday(habit({ restDays: [SUNDAY] }), MON2)).toBe(false)
    expect(isRestWeekday(weekly(3, [SUNDAY]), SUN1)).toBe(false)
    expect(restDaysOf(weekly(3, [SUNDAY]))).toEqual([])
    expect(restDaysOf(habit({ restDays: [1, 2] }))).toEqual([1, 2])
    expect(restDaysOf(habit())).toEqual([])
  })
  it('a done log overrides a rest-day log on the same day; deleted ones are ignored', () => {
    const deleted = { ...rest(WED4), deletedAt: 9 }
    const logs = [rest(MON2), log(MON2), rest(TUE3), deleted]
    expect([...skippedDates('h1', logs)]).toEqual([TUE3])
    expect(isRestLog(rest(MON2))).toBe(true)
    expect(isRestLog(log(MON2, { skipped: true }))).toBe(false)
  })
  it('restReason names why, pause first, and is null when done', () => {
    const h = habit({ restDays: [SUNDAY] })
    const p = [pause(SUN1, SUN1)]
    expect(restReason(h, SUN1, [], p)).toBe('paused')
    expect(restReason(h, SUN1, [], [])).toBe('rest-day')
    expect(restReason(h, MON2, [rest(MON2)], [])).toBe('skipped')
    expect(restReason(h, SUN1, done(SUN1), p)).toBeNull()
    expect(restReason(h, MON2, [], [])).toBeNull()
  })
})

describe('neutralFor', () => {
  it('combines rest weekday, rest log and pause, but never a done day', () => {
    const h = habit({ restDays: [SUNDAY] })
    const isNeutral = neutralFor(h, [rest(MON2), ...done(SUN8)], [pause(TUE3, TUE3)])
    expect(isNeutral(SUN1)).toBe(true)
    expect(isNeutral(MON2)).toBe(true)
    expect(isNeutral(TUE3)).toBe(true)
    expect(isNeutral(WED4)).toBe(false)
    expect(isNeutral(SUN8)).toBe(false) // done on a rest day
  })
  it('ignores other habits logs', () => {
    const other = log(MON2, { habitId: 'h2', done: false, skipped: true })
    expect(neutralFor(habit(), [other])(MON2)).toBe(false)
  })
  it('lists neutral days in a window', () => {
    const h = habit({ restDays: [SATURDAY, SUNDAY] })
    expect(neutralDaysIn(h, [], [], MON2, SUN8)).toEqual([SAT7, SUN8])
  })
})

describe('weekly scaling', () => {
  it('scales ceil(target * active / 7)', () => {
    expect(scaledTarget(3, 7)).toBe(3)
    expect(scaledTarget(3, 4)).toBe(2)
    expect(scaledTarget(3, 1)).toBe(1)
    expect(scaledTarget(3, 0)).toBe(0)
    expect(scaledTarget(7, 3)).toBe(3)
    expect(scaledTarget(0, 5)).toBe(1)
  })
  it('counts active days and the week target', () => {
    const isNeutral = neutralFor(weekly(3), [], [pause(MON2, WED4)])
    expect(activeDaysInWeek(MON2, isNeutral)).toBe(4)
    expect(weekTarget(3, MON2, isNeutral)).toBe(2)
    expect(weekTarget(3, '2026-02-23', isNeutral)).toBe(3)
  })
  it('a done day in a paused stretch is active again', () => {
    const w = weekly(3)
    const l = done(MON2)
    expect(activeDaysInWeek(MON2, neutralFor(w, l, [pause(MON2, SUN8)]))).toBe(1)
  })
})

describe('currentStreak with neutral days (daily)', () => {
  // Rest on Sundays; done Fri 27, Sat 28, Mon 02, Tue 03.
  const h = habit({ restDays: [SUNDAY] })
  const logs = done('2026-02-27', '2026-02-28', MON2, TUE3)

  it('breaks on the rest day without the rule', () => {
    expect(currentStreak(h, logs, WED4, 1)).toBe(2)
  })
  it('steps over a rest weekday without extending the streak', () => {
    expect(currentStreak(h, logs, WED4, 1, neutralFor(h, logs))).toBe(4)
  })
  it('doing it on the rest day anyway extends the streak', () => {
    const l = [...logs, ...done(SUN1)]
    expect(currentStreak(h, l, WED4, 1, neutralFor(h, l))).toBe(5)
  })
  it('a rest day today does not break it, and today unfinished never does', () => {
    const l = done('2026-03-06', SAT7)
    expect(currentStreak(h, l, SUN8, 1, neutralFor(h, l))).toBe(2)
  })
  it('a one-off rest day bridges the gap', () => {
    const plain = habit()
    const l = [...done('2026-02-28', SUN1, TUE3), rest(MON2)]
    expect(currentStreak(plain, l, TUE3, 1)).toBe(1)
    expect(currentStreak(plain, l, TUE3, 1, neutralFor(plain, l))).toBe(3)
  })
  it('a pause bridges the gap, and an unfinished today inside it keeps the streak', () => {
    const plain = habit()
    const l = done('2026-02-27', '2026-02-28', SUN1)
    const p = [pause(MON2, WED4)]
    expect(currentStreak(plain, l, WED4, 1, neutralFor(plain, l, p))).toBe(3)
  })
  it('a missed day outside the pause still breaks it', () => {
    const plain = habit()
    const l = done('2026-02-26', SUN1)
    const p = [pause(MON2, WED4)]
    expect(currentStreak(plain, l, WED4, 1, neutralFor(plain, l, p))).toBe(1)
  })
  it('an open pause since long ago terminates and keeps the old streak', () => {
    const plain = habit()
    const l = done('2026-01-09', '2026-01-10')
    const p = [pause('2026-01-11', null)]
    expect(currentStreak(plain, l, WED4, 1, neutralFor(plain, l, p))).toBe(2)
  })
  it('a rest on every weekday terminates', () => {
    const all = habit({ restDays: [0, 1, 2, 3, 4, 5, 6] })
    expect(currentStreak(all, [], WED4, 1, neutralFor(all, []))).toBe(0)
    const l = done('2026-01-10')
    expect(currentStreak(all, l, WED4, 1, neutralFor(all, l))).toBe(1)
  })
  it('a rest day alone never creates a streak', () => {
    const plain = habit()
    const l = [rest(TUE3)]
    expect(currentStreak(plain, l, WED4, 1, neutralFor(plain, l))).toBe(0)
  })
})

describe('bestStreak with neutral days', () => {
  it('runs across rest weekdays but not across real misses', () => {
    const h = habit({ restDays: [SUNDAY] })
    const l = done('2026-02-27', '2026-02-28', MON2, TUE3, '2026-03-06')
    expect(bestStreak(h, l, 1)).toBe(2)
    expect(bestStreak(h, l, 1, neutralFor(h, l))).toBe(4) // Wed 04, Thu 05 were missed
  })
  it('bridges pauses and one-off rest days', () => {
    const plain = habit()
    const l = [...done('2026-02-27', '2026-02-28', WED4, '2026-03-05'), rest(MON2)]
    const p = [pause(SUN1, SUN1), pause(TUE3, TUE3)]
    expect(bestStreak(plain, l, 1, neutralFor(plain, l, p))).toBe(4)
    expect(bestStreak(plain, l, 1, neutralFor(plain, l, [pause(SUN1, SUN1)]))).toBe(2)
  })
  it('is 0 with nothing done', () => {
    const l = [rest(MON2)]
    expect(bestStreak(habit(), l, 1, neutralFor(habit(), l))).toBe(0)
  })
})

describe('weekly streaks with pauses', () => {
  const h = weekly(3)
  // Weeks starting Monday: Feb 16, Feb 23, Mar 02.
  const wk16 = ['2026-02-16', '2026-02-17', '2026-02-18']
  const wk02 = [MON2, TUE3, WED4]

  it('a fully paused week is skipped, neither breaking nor extending', () => {
    const l = done(...wk16, ...wk02)
    const p = [pause('2026-02-23', '2026-03-01')]
    expect(currentStreak(h, l, WED4, 1)).toBe(1)
    expect(currentStreak(h, l, WED4, 1, neutralFor(h, l, p))).toBe(2)
  })
  it('scales the target in a partly paused week', () => {
    // Mon-Thu paused: 3 active days, target ceil(9/7) = 2.
    const p = [pause('2026-02-23', '2026-02-26')]
    const l = done(...wk16, '2026-02-27', '2026-02-28')
    expect(currentStreak(h, l, SUN8, 1)).toBe(0)
    expect(currentStreak(h, l, SUN8, 1, neutralFor(h, l, p))).toBe(2)
  })
  it('an unfinished or fully paused current week does not break it', () => {
    const l = done(...wk16)
    const p = [pause('2026-02-23', null)]
    expect(currentStreak(h, l, WED4, 1, neutralFor(h, l, p))).toBe(1)
  })
  it('best streak crosses a paused week', () => {
    const l = done(...wk16, ...wk02)
    const p = [pause('2026-02-23', '2026-03-01')]
    expect(bestStreak(h, l, 1)).toBe(1)
    expect(bestStreak(h, l, 1, neutralFor(h, l, p))).toBe(2)
  })
  it('one-off rest days shrink a weekly target too', () => {
    const l = [rest(MON2), rest(TUE3), rest(WED4), rest('2026-03-05')]
    expect(weekTarget(3, MON2, neutralFor(h, l))).toBe(2)
  })
})

describe('completionRate with neutral days', () => {
  const h = habit({ restDays: [SATURDAY, SUNDAY] })

  it('leaves neutral days out of the denominator', () => {
    const l = done(MON2, TUE3)
    expect(completionRate(h, l, MON2, SUN8, 1)).toBeCloseTo(2 / 7)
    expect(completionRate(h, l, MON2, SUN8, 1, neutralFor(h, l))).toBeCloseTo(2 / 5)
  })
  it('a done rest day counts as expected and done', () => {
    const l = done(MON2, SAT7)
    expect(completionRate(h, l, MON2, SUN8, 1, neutralFor(h, l))).toBeCloseTo(2 / 6)
  })
  it('pauses and rest-day logs are excluded too', () => {
    const plain = habit()
    const l = [...done(MON2), rest(TUE3)]
    const p = [pause(WED4, SUN8)]
    expect(completionRate(plain, l, MON2, SUN8, 1, neutralFor(plain, l, p))).toBe(1)
  })
  it('is null when every day is neutral', () => {
    const p = [pause(MON2, SUN8)]
    expect(completionRate(habit(), [], MON2, SUN8, 1, neutralFor(habit(), [], p))).toBeNull()
  })
  it('weekly: scaled target per week, neutral weeks dropped', () => {
    const w = weekly(3)
    const l = done(MON2, TUE3, WED4)
    // Week of Feb 23 fully paused; the week of Mar 02 has 3 of 3.
    const p = [pause('2026-02-23', '2026-03-01')]
    expect(completionRate(w, l, '2026-02-23', SUN8, 1)).toBeCloseTo(3 / 6)
    expect(completionRate(w, l, '2026-02-23', SUN8, 1, neutralFor(w, l, p))).toBe(1)
  })
  it('weekly: a partly paused week expects a smaller target', () => {
    const w = weekly(3)
    const l = done('2026-02-27', '2026-02-28')
    const p = [pause('2026-02-23', '2026-02-26')]
    expect(completionRate(w, l, '2026-02-23', '2026-03-01', 1, neutralFor(w, l, p))).toBe(1)
  })
})

describe('isDueOn with neutral days', () => {
  it('a rest weekday, rest log or pause is not due', () => {
    const h = habit({ restDays: [SUNDAY] })
    expect(isDueOn(h, SUN1, [], neutralFor(h, []), 1)).toBe(false)
    expect(isDueOn(h, MON2, [], neutralFor(h, []), 1)).toBe(true)
    const l = [rest(MON2)]
    expect(isDueOn(h, MON2, l, neutralFor(h, l), 1)).toBe(false)
    const p = [pause(MON2, null)]
    expect(isDueOn(h, WED4, [], neutralFor(h, [], p), 1)).toBe(false)
  })
  it('a done day stays listed so it can be undone', () => {
    const h = habit({ restDays: [SUNDAY] })
    const l = done(SUN1)
    expect(isDueOn(h, SUN1, l, neutralFor(h, l), 1)).toBe(true)
  })
  it('weekly habits stop being due at the scaled target', () => {
    const w = weekly(3)
    const p = [pause(MON2, WED4)] // 4 active days -> target 2
    const two = done('2026-03-05', '2026-03-06')
    const one = done('2026-03-05')
    expect(isDueOn(w, SAT7, two, neutralFor(w, two, p), 1)).toBe(false)
    expect(isDueOn(w, SAT7, one, neutralFor(w, one, p), 1)).toBe(true)
  })
})

describe('weekProgress and recentDays with neutral days', () => {
  it('scales the target and flags a fully neutral week', () => {
    const w = weekly(3)
    const l = done('2026-03-05', '2026-03-06')
    expect(weekProgress(w, l, WED4, 1, neutralFor(w, l, [pause(MON2, WED4)]))).toMatchObject({
      count: 2,
      target: 2,
      met: true,
      neutral: false,
    })
    const all = neutralFor(w, [], [pause(MON2, SUN8)])
    expect(weekProgress(w, [], WED4, 1, all)).toMatchObject({
      target: 0,
      met: false,
      neutral: true,
    })
  })
  it('daily habits keep a target of 1', () => {
    expect(weekProgress(habit(), [], WED4, 1)).toMatchObject({ target: 1, neutral: false })
  })
  it('marks neutral days in the strip, never a done one', () => {
    const h = habit({ restDays: [SUNDAY] })
    const l = done(MON2)
    const days = recentDays('h1', l, TUE3, 3, neutralFor(h, l))
    expect(days.map((d) => [d.date, d.done, d.neutral])).toEqual([
      [SUN1, false, true],
      [MON2, true, false],
      [TUE3, false, false],
    ])
  })
})
