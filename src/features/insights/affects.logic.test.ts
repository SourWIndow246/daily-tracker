import { describe, expect, it } from 'vitest'
import { addDays } from '@/core/dates'
import type {
  BadHabit,
  BadHabitLog,
  BaseRow,
  Habit,
  MoodLog,
  SleepLog,
  WaterLog,
  Workout,
} from '@/core/types'
import {
  buildDays,
  compareGroups,
  findInsights,
  insightsFor,
  type AffectsData,
  type DayFacts,
  type Factor,
  type Outcome,
} from './affects.logic'

const base = (): BaseRow => ({
  id: Math.random().toString(36).slice(2),
  userId: null,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  dirty: 0,
})
const empty = (): AffectsData => ({
  habits: [],
  habitLogs: [],
  moodLogs: [],
  sleepLogs: [],
  waterLogs: [],
  workouts: [],
  expenses: [],
  badHabits: [],
  badHabitLogs: [],
  tasks: [],
})
/** Deterministic noise in [-0.5, 0.5). */
function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0
    return a / 4294967296 - 0.5
  }
}
const START = '2026-01-01'
const mood = (date: string, m: number, energy = 3): MoodLog => ({
  ...base(),
  date,
  mood: Math.max(1, Math.min(5, Math.round(m))) as MoodLog['mood'],
  energy: energy as MoodLog['energy'],
  tags: [],
})
const sleep = (date: string, hours: number): SleepLog => ({
  ...base(),
  date,
  bedTime: '23:00',
  wakeTime: '07:00',
  hours,
  quality: 3,
})
const water = (date: string, glasses: number): WaterLog => ({ ...base(), date, glasses })
const workout = (date: string): Workout => ({
  ...base(),
  date,
  type: 'Run',
  minutes: 30,
  intensity: 2,
})

/** Slept 8h on even days, 6h on odd; mood is about 4 vs about 3 (rounded to whole points). */
function sleepMoodData(days = 60): AffectsData {
  const d = empty()
  const r = rng(7)
  for (let i = 0; i < days; i++) {
    const date = addDays(START, i)
    const good = i % 2 === 0
    d.sleepLogs.push(sleep(date, good ? 8 : 6))
    d.moodLogs.push(mood(date, (good ? 4 : 3) + r() * 0.6))
  }
  return d
}
const settings = { waterGoal: 8 }
const run = (data: AffectsData, n: number) =>
  insightsFor(START, addDays(START, n - 1), data, settings)

describe('compareGroups', () => {
  it('needs at least 5 days in each group and 14 in total', () => {
    expect(compareGroups([1, 1, 1, 1], [5, 5, 5, 5, 5, 5, 5, 5, 5, 5])).toBeNull()
    expect(compareGroups([1, 2, 1, 2, 1], [5, 6, 5, 6, 5, 6, 5])).toBeNull()
  })
  it('finds a clear gap', () => {
    const c = compareGroups([4, 5, 4, 5, 4, 5, 4, 5], [2, 3, 2, 3, 2, 3, 2, 3])
    expect(c?.diff).toBeCloseTo(2)
    expect(c?.p).toBeLessThan(0.01)
  })
  it('ignores identical groups and tiny gaps', () => {
    const a = [3, 4, 3, 4, 3, 4, 3, 4]
    expect(compareGroups(a, [...a])).toBeNull()
    expect(
      compareGroups([3.1, 3.2, 3.0, 3.1, 3.2, 3.0, 3.1], [3, 3.1, 3.2, 3.0, 3.1, 3.2, 3.0]),
    ).toBeNull()
  })
  it('is deterministic', () => {
    const yes = [4, 5, 4, 5, 4, 5, 4, 5]
    const no = [2, 3, 2, 3, 2, 3, 2, 3]
    expect(compareGroups(yes, no, 'a')).toEqual(compareGroups(yes, no, 'a'))
  })
})

describe('findInsights', () => {
  it('reports a real sleep and mood link in plain words', () => {
    const { findings, trackedDays } = run(sleepMoodData(), 60)
    expect(trackedDays).toBe(60)
    const f = findings.find((x) => x.id === 'sleep-7:mood')
    expect(f).toBeDefined()
    expect(f?.sentence).toMatch(/^On days you slept 7 hours or more, your mood was 1\.\d higher\.$/)
    expect(f?.yes.n).toBe(30)
    expect(f?.no.n).toBe(30)
    expect(f?.higher).toBe(true)
    expect(f?.yes.text).toMatch(/out of 5$/)
  })

  it('never compares a measure with itself', () => {
    const { findings } = run(sleepMoodData(), 60)
    expect(findings.some((f) => f.factorId === 'sleep-7' && f.outcomeId === 'sleep')).toBe(false)
    expect(findings.some((f) => f.factorId === 'mood-low' && f.outcomeId === 'mood')).toBe(false)
  })

  it('says "less" when the direction flips', () => {
    const d = empty()
    const r = rng(3)
    for (let i = 0; i < 40; i++) {
      const date = addDays(START, i)
      const worked = i % 2 === 0
      if (worked) d.workouts.push(workout(date))
      d.sleepLogs.push(sleep(date, (worked ? 6 : 7.5) + r() * 0.3))
    }
    const f = run(d, 40).findings.find((x) => x.id === 'workout:sleep')
    expect(f?.higher).toBe(false)
    expect(f?.sentence).toMatch(/^On days you worked out, you slept \d+ minutes less\.$/)
  })

  it('says nothing with fewer than 14 tracked days', () => {
    const { findings, trackedDays } = run(sleepMoodData(12), 12)
    expect(trackedDays).toBe(12)
    expect(findings).toEqual([])
  })

  it('says nothing when one side has under 5 days', () => {
    const d = empty()
    for (let i = 0; i < 30; i++) {
      const date = addDays(START, i)
      d.sleepLogs.push(sleep(date, i < 3 ? 8 : 6))
      d.moodLogs.push(mood(date, i < 3 ? 5 : 2))
    }
    expect(run(d, 30).findings).toEqual([])
  })

  it('does not report noise', () => {
    const d = empty()
    const r = rng(42)
    for (let i = 0; i < 90; i++) {
      const date = addDays(START, i)
      d.sleepLogs.push(sleep(date, 6.5 + r() * 3))
      d.moodLogs.push(mood(date, 3 + r() * 3, Math.round(3 + r() * 3)))
      d.waterLogs.push(water(date, Math.round(6 + r() * 6)))
      if (r() > 0) d.workouts.push(workout(date))
    }
    expect(run(d, 90).findings).toEqual([])
  })

  it('ranks by strength and returns at most 5, 2 per factor', () => {
    const d = sleepMoodData(60)
    for (let i = 0; i < 60; i++) {
      const date = addDays(START, i)
      const good = i % 2 === 0
      d.waterLogs.push(water(date, good ? 9 : 4))
      if (good) d.workouts.push(workout(date))
    }
    const { findings } = run(d, 60)
    expect(findings.length).toBeGreaterThan(0)
    expect(findings.length).toBeLessThanOrEqual(5)
    const strengths = findings.map((f) => f.strength)
    expect(strengths).toEqual([...strengths].sort((a, b) => b - a))
    const counts = new Map<string, number>()
    for (const f of findings) counts.set(f.factorId, (counts.get(f.factorId) ?? 0) + 1)
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2)
  })

  it('compares stayed-clean days from a bad habit by name', () => {
    const d = empty()
    const habit: BadHabit = {
      ...base(),
      id: 'bh1',
      name: 'Late snacking',
      archived: false,
      order: 0,
    }
    d.badHabits.push(habit)
    const r = rng(9)
    for (let i = 0; i < 40; i++) {
      const date = addDays(START, i)
      const clean = i % 2 === 0
      const log: BadHabitLog = { ...base(), badHabitId: 'bh1', date, clean }
      d.badHabitLogs.push(log)
      d.sleepLogs.push(sleep(date, (clean ? 8 : 6.7) + r() * 0.2))
    }
    const f = run(d, 40).findings.find((x) => x.id === 'clean-bh1:sleep')
    expect(f?.sentence).toMatch(
      /^On days you stayed clean from Late snacking, you slept \d+ minutes more\.$/,
    )
  })

  it('keeps one of two findings that are the same pattern seen from both sides', () => {
    const d = empty()
    for (let i = 0; i < 40; i++) {
      const date = addDays(START, i)
      const good = i % 2 === 0
      d.sleepLogs.push(sleep(date, good ? 8 : 6))
      d.moodLogs.push(mood(date, good ? 4 : 3, good ? 5 : 2))
    }
    const { findings } = run(d, 40)
    // sleep 7h -> energy and energy good -> sleep are the same pair: only the behaviour side stays.
    expect(findings.some((f) => f.id === 'sleep-7:energy')).toBe(true)
    expect(findings.some((f) => f.id === 'energy-high:sleep')).toBe(false)
    expect(findings.some((f) => f.id === 'sleep-7:mood')).toBe(true)
    expect(findings.some((f) => f.id === 'mood-low:sleep')).toBe(false)
  })

  it('accepts new factors and outcomes with one entry each', () => {
    const days: DayFacts[] = Array.from({ length: 30 }, (_, i) => ({
      date: addDays(START, i),
      tracked: true,
      waterGoal: 8,
      workoutMinutes: 0,
      spend: 0,
      habitsDone: 0,
      tasksDone: 0,
      clean: new Map(),
      mood: i % 2 === 0 ? 5 : 2,
    }))
    const factor: Factor = {
      id: 'odd',
      measures: 'odd',
      lead: 'On odd days',
      yes: 'Odd',
      no: 'Even',
      test: (d) => Number(d.date.slice(-2)) % 2 === 1,
    }
    const outcome: Outcome = {
      id: 'moodx2',
      measures: 'moodx2',
      minDiff: 0.1,
      value: (d) => (d.mood === undefined ? null : d.mood * 2),
      format: (m) => String(m),
      clause: (abs) => `things were ${abs} bigger`,
    }
    const { findings } = findInsights(days, { extraFactors: [factor], extraOutcomes: [outcome] })
    expect(findings.some((f) => f.id === 'odd:moodx2')).toBe(true)
  })
})

describe('buildDays', () => {
  it('drops days outside the window and untracked days, and sums spend', () => {
    const d = empty()
    d.moodLogs.push(mood('2026-01-02', 4), mood('2025-12-30', 4))
    d.expenses.push(
      { ...base(), date: '2026-01-02', amount: 10000, category: 'Food' },
      { ...base(), date: '2026-01-02', amount: 5000, category: 'Food' },
    )
    const days = buildDays('2026-01-01', '2026-01-05', d, settings)
    expect(days.map((x) => x.date)).toEqual(['2026-01-02'])
    expect(days[0]?.spend).toBe(15000)
  })

  it('counts a habit once a day, however many devices ticked it', () => {
    const d = empty()
    const habit = (name: string): Habit => ({
      ...base(),
      ...{ name, icon: 'BookOpen', color: 'teal', archived: false, order: 0 },
      schedule: { kind: 'daily' },
    })
    const [read, walk] = [habit('Read'), habit('Walk')]
    d.habits.push(read, walk)
    const tick = (h: Habit, date: string) => ({ ...base(), habitId: h.id, date, done: true })
    d.habitLogs.push(tick(read, '2026-01-02'), tick(read, '2026-01-02'), tick(walk, '2026-01-02'))
    d.habitLogs.push(tick(read, '2026-01-03'))
    const days = buildDays('2026-01-01', '2026-01-05', d, settings)
    expect(days.map((x) => x.habitsDone)).toEqual([2, 1])
  })
})
