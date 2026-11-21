import { describe, expect, it } from 'vitest'
import { addDays } from '@/core/dates'
import type { DateKey, FlowLevel } from '@/core/types'
import {
  DEFAULT_CYCLE_LENGTH,
  DEFAULT_PERIOD_LENGTH,
  STALE_AFTER_DAYS,
  averageCycleLength,
  averagePeriodLength,
  daysBetween,
  groupPeriods,
  nextPeriodPhrase,
  nextPeriodShort,
  project,
  summarize,
  type LoggedDay,
} from './cycle.logic'

const run = (start: DateKey, n: number, flow: FlowLevel = 'medium'): LoggedDay[] =>
  Array.from({ length: n }, (_, i) => ({ date: addDays(start, i), flow }))

/** Periods of `len` days starting at `first`, then every `gaps[i]` days. */
function history(first: DateKey, gaps: number[], len = 5): LoggedDay[] {
  const out = run(first, len)
  let start = first
  for (const g of gaps) {
    start = addDays(start, g)
    out.push(...run(start, len))
  }
  return out
}

describe('daysBetween', () => {
  it('counts calendar days, signed, across month ends, leap days and DST', () => {
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0)
    expect(daysBetween('2026-01-31', '2026-02-01')).toBe(1)
    expect(daysBetween('2026-02-01', '2026-01-31')).toBe(-1)
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2)
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
    expect(daysBetween('2026-10-30', '2026-11-02')).toBe(3)
  })
})

describe('groupPeriods', () => {
  it('returns nothing for no logs', () => {
    expect(groupPeriods([])).toEqual([])
  })

  it('groups consecutive days into one period', () => {
    const p = groupPeriods(run('2026-03-01', 5))
    expect(p).toEqual([{ start: '2026-03-01', end: '2026-03-05', length: 5, spottingOnly: false }])
  })

  it('treats a one-day gap as the same period but a two-day gap as a new one', () => {
    const oneGap = groupPeriods([
      { date: '2026-03-01', flow: 'medium' },
      { date: '2026-03-03', flow: 'light' },
    ])
    expect(oneGap).toHaveLength(1)
    expect(oneGap[0]).toMatchObject({ start: '2026-03-01', end: '2026-03-03', length: 3 })
    const twoGap = groupPeriods([
      { date: '2026-03-01', flow: 'medium' },
      { date: '2026-03-04', flow: 'light' },
    ])
    expect(twoGap).toHaveLength(2)
  })

  it('sorts unsorted input and merges duplicate dates', () => {
    const p = groupPeriods([
      { date: '2026-03-03', flow: 'light' },
      { date: '2026-03-01', flow: 'heavy' },
      { date: '2026-03-02', flow: 'medium' },
      { date: '2026-03-02', flow: 'light' },
    ])
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ start: '2026-03-01', end: '2026-03-03', length: 3 })
  })

  it('separates periods a cycle apart, oldest first, across a year end', () => {
    const p = groupPeriods([...run('2026-01-20', 3), ...run('2025-12-23', 4)])
    expect(p.map((x) => x.start)).toEqual(['2025-12-23', '2026-01-20'])
    expect(p.map((x) => x.length)).toEqual([4, 3])
  })

  it('flags groups with only spotting', () => {
    const p = groupPeriods([
      ...run('2026-03-01', 2, 'spotting'),
      ...run('2026-04-01', 2, 'spotting'),
      { date: '2026-04-03', flow: 'light' },
    ])
    expect(p.map((x) => x.spottingOnly)).toEqual([true, false])
  })

  it('does not mutate its input', () => {
    const input = [...run('2026-03-05', 2), ...run('2026-03-01', 2)]
    const copy = structuredClone(input)
    groupPeriods(input)
    expect(input).toEqual(copy)
  })
})

describe('averageCycleLength', () => {
  const periodsOf = (gaps: number[]) => groupPeriods(history('2026-01-01', gaps))

  it('defaults to 28 with no data, one period, or only one finished cycle', () => {
    expect(averageCycleLength([])).toBe(DEFAULT_CYCLE_LENGTH)
    expect(averageCycleLength(periodsOf([]))).toBe(28)
    expect(averageCycleLength(periodsOf([30]))).toBe(28)
  })

  it('averages two or more finished cycles, rounded', () => {
    expect(averageCycleLength(periodsOf([30, 30]))).toBe(30)
    expect(averageCycleLength(periodsOf([28, 29]))).toBe(29) // 28.5 rounds up
    expect(averageCycleLength(periodsOf([26, 27, 31]))).toBe(28)
  })

  it('uses only the last six cycles', () => {
    // Four old 40-day cycles then six 26-day ones: only the six 26s count.
    const avg = averageCycleLength(periodsOf([40, 40, 40, 40, 26, 26, 26, 26, 26, 26]))
    expect(avg).toBe(26)
  })

  it('clamps to 21-45', () => {
    expect(averageCycleLength(periodsOf([17, 17, 17]))).toBe(21)
    expect(averageCycleLength(periodsOf([60, 60, 60]))).toBe(45)
  })

  it('ignores implausible gaps (a missed month of logging, or two bursts a few days apart)', () => {
    // 200 days apart is not a cycle; 8 days apart is noise. Only the 28s count.
    const avg = averageCycleLength(periodsOf([28, 200, 28, 8, 28]))
    expect(avg).toBe(28)
  })
})

describe('averagePeriodLength', () => {
  const today = '2026-12-01'

  it('defaults to 5 with no finished period', () => {
    expect(averagePeriodLength([], today)).toBe(DEFAULT_PERIOD_LENGTH)
  })

  it('skips a period that may still be going', () => {
    const ongoing = groupPeriods(run('2026-11-29', 3)) // ended today
    expect(averagePeriodLength(ongoing, '2026-12-01')).toBe(5)
    const yesterday = groupPeriods(run('2026-11-28', 3)) // ended yesterday
    expect(averagePeriodLength(yesterday, '2026-12-01')).toBe(5)
    const finished = groupPeriods(run('2026-11-25', 3)) // ended 4 days ago
    expect(averagePeriodLength(finished, '2026-12-01')).toBe(3)
  })

  it('averages finished periods, rounded, from the last six', () => {
    const logs = [...run('2026-01-01', 7), ...run('2026-02-01', 4), ...run('2026-03-01', 4)]
    expect(averagePeriodLength(groupPeriods(logs), today)).toBe(5) // 15/3
    const many = [
      ...run('2025-01-01', 9), // dropped: older than the last six
      ...[1, 2, 3, 4, 5, 6].flatMap((m) => run(`2025-0${m + 1}-10`, 4)),
    ]
    expect(averagePeriodLength(groupPeriods(many), today)).toBe(4)
  })

  it('clamps absurd values', () => {
    const long = groupPeriods([
      ...run('2026-01-01', 2),
      { date: '2026-01-04', flow: 'light' },
      ...run('2026-01-06', 20),
    ])
    expect(averagePeriodLength(long, today)).toBe(10)
  })
})

describe('summarize: nothing or little logged', () => {
  const today = '2026-06-15'

  it('has no cycle day and no prediction with an empty log', () => {
    const s = summarize([], today)
    expect(s).toMatchObject({
      periods: [],
      cycles: [],
      avgCycleLength: 28,
      avgPeriodLength: 5,
      basedOnLogs: false,
      lastStart: null,
      cycleDay: null,
      next: null,
      inPeriod: false,
    })
  })

  it('a single logged day: day 1 today, default 28-day cycle, wide range', () => {
    const s = summarize([{ date: today, flow: 'medium' }], today)
    expect(s.cycleDay).toBe(1)
    expect(s.inPeriod).toBe(true)
    expect(s.basedOnLogs).toBe(false)
    expect(s.next).toEqual({
      start: '2026-07-13',
      from: '2026-07-10',
      to: '2026-07-16',
      daysUntil: 28,
    })
    expect(s.cycles).toEqual([{ start: today, length: null, periodLength: 1 }])
  })

  it('a single logged day last week counts the days since', () => {
    const s = summarize([{ date: '2026-06-08', flow: 'light' }], today)
    expect(s.cycleDay).toBe(8)
    expect(s.inPeriod).toBe(false)
    expect(s.next?.daysUntil).toBe(21)
  })

  it('spotting alone is not a period', () => {
    const s = summarize(run('2026-06-10', 2, 'spotting'), today)
    expect(s.periods).toEqual([])
    expect(s.cycleDay).toBeNull()
    expect(s.next).toBeNull()
  })

  it('spotting in the middle of a cycle does not start a new cycle', () => {
    const logs = [
      ...history('2026-03-01', [28, 28]),
      { date: '2026-04-15', flow: 'spotting' as const },
    ]
    const s = summarize(logs, '2026-05-10')
    expect(s.periods).toHaveLength(3)
    expect(s.cycles.map((c) => c.length)).toEqual([null, 28, 28])
  })
})

describe('summarize: regular and irregular histories', () => {
  it('regular 28-day cycles predict the next start exactly with a tight range', () => {
    const logs = history('2026-01-01', [28, 28, 28, 28]) // starts Jan 1, Jan 29, Feb 26, Mar 26, Apr 23
    const s = summarize(logs, '2026-05-01')
    expect(s.basedOnLogs).toBe(true)
    expect(s.cyclesUsed).toBe(4)
    expect(s.lastStart).toBe('2026-04-23')
    expect(s.cycleDay).toBe(9)
    expect(s.next).toEqual({
      start: '2026-05-21',
      from: '2026-05-20',
      to: '2026-05-22',
      daysUntil: 20,
    })
  })

  it('lists cycles newest first with length and period length', () => {
    const s = summarize(history('2026-01-01', [30, 27]), '2026-03-20')
    expect(s.cycles).toEqual([
      { start: '2026-02-27', length: null, periodLength: 5 },
      { start: '2026-01-31', length: 27, periodLength: 5 },
      { start: '2026-01-01', length: 30, periodLength: 5 },
    ])
  })

  it('irregular cycles widen the range (capped at 5 days either side)', () => {
    const s = summarize(history('2026-01-01', [24, 35, 26, 40]), '2026-06-30')
    expect(s.avgCycleLength).toBe(31)
    expect(s.next).not.toBeNull()
    const n = s.next
    if (!n) return
    expect(daysBetween(n.from, n.start)).toBe(5)
    expect(daysBetween(n.start, n.to)).toBe(5)
  })

  it('very regular cycles never give a range narrower than one day each side', () => {
    const s = summarize(history('2026-01-01', [30, 30]), '2026-03-10')
    const n = s.next
    expect(n && daysBetween(n.from, n.start)).toBe(1)
  })

  it('an average outside 21-45 is clamped for the prediction', () => {
    const s = summarize(history('2026-01-01', [60, 60]), '2026-05-01')
    expect(s.avgCycleLength).toBe(45)
    expect(s.next?.start).toBe(addDays(s.lastStart ?? '', 45))
  })
})

describe('summarize: timing edge cases', () => {
  it('ignores days logged in the future', () => {
    const today = '2026-06-15'
    const logs = [...history('2026-04-20', [28]), ...run('2026-06-20', 3), ...run('2026-07-18', 2)]
    const s = summarize(logs, today)
    expect(s.lastStart).toBe('2026-05-18')
    expect(s.cycleDay).toBe(29)
    expect(s.periods).toHaveLength(2)
    expect(s.cycles[0]?.length).toBeNull()
  })

  it('a log that only exists in the future gives nothing yet', () => {
    const s = summarize(run('2026-06-20', 3), '2026-06-15')
    expect(s.lastStart).toBeNull()
    expect(s.cycleDay).toBeNull()
    expect(s.next).toBeNull()
  })

  it('late period: daysUntil goes negative and the phrase says so', () => {
    const s = summarize(history('2026-01-01', [28, 28]), '2026-03-31') // last start Feb 26, due Mar 26
    expect(s.cycleDay).toBe(34)
    expect(s.next?.daysUntil).toBe(-5)
    expect(s.next && nextPeriodPhrase(s.next)).toBe('Period may be ~5 days late')
  })

  it('a log that is out of date (over 90 days) shows no cycle day or prediction', () => {
    const logs = run('2026-01-01', 5)
    const fresh = summarize(logs, addDays('2026-01-01', STALE_AFTER_DAYS))
    expect(fresh.stale).toBe(false)
    expect(fresh.cycleDay).toBe(STALE_AFTER_DAYS + 1)
    const old = summarize(logs, addDays('2026-01-01', STALE_AFTER_DAYS + 1))
    expect(old.stale).toBe(true)
    expect(old.cycleDay).toBeNull()
    expect(old.next).toBeNull()
    expect(old.lastStart).toBe('2026-01-01')
  })

  it('is in a period while the latest log is today or yesterday, not after', () => {
    const logs = run('2026-06-10', 3) // 10, 11, 12
    expect(summarize(logs, '2026-06-12').inPeriod).toBe(true)
    expect(summarize(logs, '2026-06-13').inPeriod).toBe(true)
    expect(summarize(logs, '2026-06-14').inPeriod).toBe(false)
  })

  it('works across a year boundary and a leap day', () => {
    const s = summarize(history('2023-12-20', [28, 28]), '2024-03-01')
    expect(s.periods.map((p) => p.start)).toEqual(['2023-12-20', '2024-01-17', '2024-02-14'])
    expect(s.cycleDay).toBe(17)
    expect(s.next?.start).toBe('2024-03-13')
  })

  it('does not mutate its input and is order-independent', () => {
    const logs = history('2026-01-01', [28, 29, 27])
    const reversed = [...logs].reverse()
    const copy = structuredClone(logs)
    expect(summarize(reversed, '2026-05-10')).toEqual(summarize(logs, '2026-05-10'))
    expect(logs).toEqual(copy)
  })
})

describe('project', () => {
  const today = '2026-05-01'
  const logs = history('2026-04-03', []) // one period, Apr 3-7; default 28-day cycle
  const s = summarize(logs, today)
  const p = project(s, today)

  it('predicts period days for the next three cycles, as long as the average period', () => {
    // Starts: May 1, May 29, Jun 26 (3-day-wide windows not needed; 5 days each).
    expect([...p.periodDays].sort()).toEqual([
      '2026-05-01',
      '2026-05-02',
      '2026-05-03',
      '2026-05-04',
      '2026-05-05',
      '2026-05-29',
      '2026-05-30',
      '2026-05-31',
      '2026-06-01',
      '2026-06-02',
      '2026-06-26',
      '2026-06-27',
      '2026-06-28',
      '2026-06-29',
      '2026-06-30',
    ])
  })

  it('puts ovulation 14 days before the next start and the fertile window at -5..+1 around it', () => {
    // Next start May 1 -> ovulation Apr 17 (past, dropped). Next: May 29 -> ovulation May 15.
    expect(p.ovulationDays.has('2026-05-15')).toBe(true)
    expect(p.ovulationDays.has('2026-04-17')).toBe(false)
    expect([...p.fertileDays].filter((d) => d >= '2026-05-01' && d <= '2026-05-31').sort()).toEqual(
      [
        '2026-05-10',
        '2026-05-11',
        '2026-05-12',
        '2026-05-13',
        '2026-05-14',
        '2026-05-15',
        '2026-05-16',
      ],
    )
  })

  it('never marks days before today', () => {
    const later = project(s, '2026-05-20')
    expect(
      [...later.periodDays, ...later.fertileDays, ...later.ovulationDays].every(
        (d) => d >= '2026-05-20',
      ),
    ).toBe(true)
  })

  it('uses the average period length from the person logs', () => {
    const logs3 = history('2026-01-01', [28, 28], 3)
    const s3 = summarize(logs3, '2026-03-20')
    expect(s3.avgPeriodLength).toBe(3)
    const next = s3.next?.start ?? ''
    const proj = project(s3, '2026-03-20')
    expect(proj.periodDays.has(next)).toBe(true)
    expect(proj.periodDays.has(addDays(next, 2))).toBe(true)
    expect(proj.periodDays.has(addDays(next, 3))).toBe(false)
  })

  it('is empty without a basis or when the log is out of date', () => {
    for (const sum of [summarize([], today), summarize(run('2025-01-01', 4), today)]) {
      const e = project(sum, today)
      expect(e.periodDays.size + e.fertileDays.size + e.ovulationDays.size).toBe(0)
    }
  })
})

describe('nextPeriodPhrase', () => {
  const at = (daysUntil: number) => ({ start: 'x', from: 'x', to: 'x', daysUntil })
  it('reads naturally for each case', () => {
    expect(nextPeriodPhrase(at(12))).toBe('Next period in ~12 days')
    expect(nextPeriodPhrase(at(1))).toBe('Next period in ~1 day')
    expect(nextPeriodPhrase(at(0))).toBe('Next period expected today')
    expect(nextPeriodPhrase(at(-1))).toBe('Period may be ~1 day late')
  })
})

describe('nextPeriodShort', () => {
  const at = (daysUntil: number) => ({ start: 'x', from: 'x', to: 'x', daysUntil })
  it('is the compact form for the Today card', () => {
    expect(nextPeriodShort(at(9))).toBe('next in ~9 days')
    expect(nextPeriodShort(at(1))).toBe('next in ~1 day')
    expect(nextPeriodShort(at(0))).toBe('due today')
    expect(nextPeriodShort(at(-1))).toBe('~1 day late')
    expect(nextPeriodShort(at(-4))).toBe('~4 days late')
  })
})
