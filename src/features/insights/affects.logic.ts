import { rangeKeys } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import type {
  BadHabit,
  BadHabitLog,
  DateKey,
  Expense,
  Habit,
  HabitLog,
  MoodLog,
  Settings,
  SleepLog,
  Task,
  WaterLog,
  Workout,
} from '@/core/types'

/**
 * "What affects what": plain-sentence comparisons computed on the device from the person's own
 * days. Everything is a correlation ("on days you...", "came with"), never a cause.
 *
 * To add a new thing to look at (steps, medications...), add one entry to FACTORS (something that
 * splits days in two) or OUTCOMES (a number measured per day), and any new field it needs to
 * `DayFacts` and `buildDays`. Nothing else changes.
 */

export interface AffectsData {
  habits: Habit[]
  habitLogs: HabitLog[]
  moodLogs: MoodLog[]
  sleepLogs: SleepLog[]
  waterLogs: WaterLog[]
  workouts: Workout[]
  expenses: Expense[]
  badHabits: BadHabit[]
  badHabitLogs: BadHabitLog[]
  tasks: Task[]
}

export type AffectsSettings = Pick<Settings, 'waterGoal'>

/** Everything known about one day, flattened so factors and outcomes stay one-liners. */
export interface DayFacts {
  date: DateKey
  /** Any log at all that day. Days with none are not "bad days", just unknown, so they are skipped. */
  tracked: boolean
  mood?: number
  energy?: number
  sleepHours?: number
  waterGlasses?: number
  waterGoal: number
  workoutMinutes: number
  /** Minor units. */
  spend: number
  habitsDone: number
  tasksDone: number
  /** Bad habit id to whether the person stayed clean that day. */
  clean: ReadonlyMap<string, boolean>
}

const live = <T extends { deletedAt: number | null }>(rows: T[]): T[] =>
  rows.filter((r) => r.deletedAt === null)

/** One DayFacts per date in the range that has any log. */
export function buildDays(
  from: DateKey,
  to: DateKey,
  data: AffectsData,
  settings: AffectsSettings,
): DayFacts[] {
  const days = new Map<DateKey, DayFacts>()
  const get = (date: DateKey): DayFacts | undefined => {
    if (date < from || date > to) return undefined
    let d = days.get(date)
    if (!d) {
      d = {
        date,
        tracked: true,
        waterGoal: settings.waterGoal,
        workoutMinutes: 0,
        spend: 0,
        habitsDone: 0,
        tasksDone: 0,
        clean: new Map(),
      }
      days.set(date, d)
    }
    return d
  }
  for (const m of live(data.moodLogs)) {
    const d = get(m.date)
    if (d) {
      d.mood = m.mood
      d.energy = m.energy
    }
  }
  for (const s of live(data.sleepLogs)) {
    const d = get(s.date)
    if (d) d.sleepHours = s.hours
  }
  for (const w of live(data.waterLogs)) {
    const d = get(w.date)
    if (d) d.waterGlasses = w.glasses
  }
  for (const w of live(data.workouts)) {
    const d = get(w.date)
    if (d) d.workoutMinutes += w.minutes
  }
  for (const e of live(data.expenses)) {
    const d = get(e.date)
    if (d) d.spend += e.amount
  }
  const activeHabits = new Set(live(data.habits).map((h) => h.id))
  // Two devices can each have ticked the same habit and day.
  const counted = new Set<string>()
  for (const l of live(data.habitLogs)) {
    const key = `${l.habitId} ${l.date}`
    if (!l.done || !activeHabits.has(l.habitId) || counted.has(key)) continue
    counted.add(key)
    const d = get(l.date)
    if (d) d.habitsDone += 1
  }
  for (const l of live(data.badHabitLogs)) {
    const d = get(l.date)
    if (d) (d.clean as Map<string, boolean>).set(l.badHabitId, l.clean)
  }
  for (const t of live(data.tasks)) {
    if (t.doneAt === null) continue
    const d = get(toLocalKey(t.doneAt))
    if (d) d.tasksDone += 1
  }
  return rangeKeys(from, to).flatMap((k) => days.get(k) ?? [])
}

function toLocalKey(ms: number): DateKey {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// ---- Definitions ----

export interface Factor {
  id: string
  /** The measure this reads, so it is never compared with itself (an outcome of the same `measures`). */
  measures: string
  /** Start of the sentence: "On days you slept 7+ hours". */
  lead: string
  /** Names for the two groups in the detail view. */
  yes: string
  no: string
  /** A thing the person does (sleep, a workout) rather than a state they report (mood). Preferred when two findings mirror each other. */
  behaviour?: boolean
  /** true / false puts the day in a group; null leaves it out. */
  test: (d: DayFacts) => boolean | null
}

export interface Outcome {
  id: string
  measures: string
  /** Smallest difference worth mentioning, in the outcome's own unit. */
  minDiff: number
  value: (d: DayFacts) => number | null
  /** A group average for display: "3.8 out of 5". */
  format: (mean: number) => string
  /** The sentence's second half for a difference of `abs` (already rounded), or null if it rounds to nothing. */
  clause: (abs: number, higher: boolean) => string | null
}

const round1 = (n: number): number => Math.round(n * 10) / 10
const moreLess = (higher: boolean) => (higher ? 'more' : 'fewer')

export const OUTCOMES: readonly Outcome[] = [
  {
    id: 'mood',
    measures: 'mood',
    minDiff: 0.3,
    value: (d) => d.mood ?? null,
    format: (m) => `${round1(m).toFixed(1)} out of 5`,
    clause: (abs, higher) =>
      round1(abs) > 0
        ? `your mood was ${round1(abs).toFixed(1)} ${higher ? 'higher' : 'lower'}`
        : null,
  },
  {
    id: 'energy',
    measures: 'energy',
    minDiff: 0.3,
    value: (d) => d.energy ?? null,
    format: (m) => `${round1(m).toFixed(1)} out of 5`,
    clause: (abs, higher) =>
      round1(abs) > 0
        ? `your energy was ${round1(abs).toFixed(1)} ${higher ? 'higher' : 'lower'}`
        : null,
  },
  {
    id: 'sleep',
    measures: 'sleep',
    minDiff: 0.33,
    value: (d) => d.sleepHours ?? null,
    format: (h) => {
      const mins = Math.round(h * 60)
      return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')} min`
    },
    clause: (abs, higher) => {
      const mins = Math.round((abs * 60) / 5) * 5
      return mins > 0 ? `you slept ${mins} minutes ${higher ? 'more' : 'less'}` : null
    },
  },
  {
    id: 'habits',
    measures: 'habits',
    minDiff: 0.5,
    value: (d) => d.habitsDone,
    format: (m) => `${round1(m).toFixed(1)} habits`,
    clause: (abs, higher) => {
      const n = round1(abs)
      if (n <= 0) return null
      return `you did ${Number.isInteger(n) ? n : n.toFixed(1)} ${moreLess(higher)} ${n === 1 ? 'habit' : 'habits'}`
    },
  },
  {
    id: 'spend',
    measures: 'spend',
    minDiff: 5000,
    value: (d) => d.spend,
    format: (m) => formatMoney(Math.round(m / 100) * 100),
    clause: (abs, higher) => {
      const rounded = Math.round(abs / 1000) * 1000
      return rounded > 0 ? `you spent ${formatMoney(rounded)} ${higher ? 'more' : 'less'}` : null
    },
  },
  {
    id: 'water',
    measures: 'water',
    minDiff: 1,
    value: (d) => d.waterGlasses ?? null,
    format: (m) => `${round1(m).toFixed(1)} glasses`,
    clause: (abs, higher) => {
      const n = round1(abs)
      if (n <= 0) return null
      return `you drank ${Number.isInteger(n) ? n : n.toFixed(1)} ${moreLess(higher)} ${n === 1 ? 'glass' : 'glasses'}`
    },
  },
]

export const FACTORS: readonly Factor[] = [
  {
    id: 'sleep-7',
    behaviour: true,
    measures: 'sleep',
    lead: 'On days you slept 7 hours or more',
    yes: 'Slept 7 hours or more',
    no: 'Slept less than 7 hours',
    test: (d) => (d.sleepHours === undefined ? null : d.sleepHours >= 7),
  },
  {
    id: 'workout',
    behaviour: true,
    measures: 'workout',
    lead: 'On days you worked out',
    yes: 'Worked out',
    no: 'No workout',
    test: (d) => d.workoutMinutes > 0,
  },
  {
    id: 'water-goal',
    behaviour: true,
    measures: 'water',
    lead: 'On days you drank your water goal',
    yes: 'Reached the water goal',
    no: 'Below the water goal',
    test: (d) => (d.waterGlasses === undefined ? null : d.waterGlasses >= d.waterGoal),
  },
  {
    id: 'mood-low',
    measures: 'mood',
    lead: 'On days your mood was low',
    yes: 'Mood 1 or 2',
    no: 'Mood 3 or more',
    test: (d) => (d.mood === undefined ? null : d.mood <= 2),
  },
  {
    id: 'energy-high',
    measures: 'energy',
    lead: 'On days your energy was good',
    yes: 'Energy 4 or 5',
    no: 'Energy 3 or less',
    test: (d) => (d.energy === undefined ? null : d.energy >= 4),
  },
]

/** Factors that depend on the person's own bad habits: one per habit. */
export function badHabitFactors(badHabits: readonly BadHabit[]): Factor[] {
  return badHabits
    .filter((h) => h.deletedAt === null && h.name.trim() !== '')
    .map((h) => ({
      id: `clean-${h.id}`,
      behaviour: true,
      measures: `clean-${h.id}`,
      lead: `On days you stayed clean from ${h.name.trim()}`,
      yes: 'Stayed clean',
      no: 'Did not stay clean',
      test: (d: DayFacts) => d.clean.get(h.id) ?? null,
    }))
}

// ---- Statistics ----

export interface GroupStats {
  label: string
  n: number
  mean: number
  /** The mean formatted for display. */
  text: string
}

export interface Finding {
  id: string
  factorId: string
  outcomeId: string
  sentence: string
  higher: boolean
  /** Absolute difference in the outcome's own unit. */
  diff: number
  /** Cohen's d: how big the gap is compared with the day-to-day spread. */
  strength: number
  p: number
  yes: GroupStats
  no: GroupStats
}

/** Both groups need this many days, and all compared days together this many. */
export const MIN_GROUP_DAYS = 5
export const MIN_TOTAL_DAYS = 14
/** Smallest standardised gap (Cohen's d) that counts as more than a wobble. */
export const MIN_STRENGTH = 0.5
/** Permutation p-value must be below this. Deliberately strict: we test many pairs. */
export const MAX_P = 0.01
const PERMUTATIONS = 2000
/** Cheap pre-check so the permutation test only runs on plausible pairs. */
const MIN_WELCH_T = 2.4
export const MAX_FINDINGS = 5
const MAX_PER_FACTOR = 2

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length
function variance(xs: readonly number[], m: number): number {
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)
}

/** Small deterministic generator, so the same data always gives the same answer. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedOf(s: string): number {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

export interface Comparison {
  diff: number
  strength: number
  welchT: number
  p: number
}

/**
 * Compares two groups of day values: the gap between their means, how large that is next to the
 * spread of the days (Cohen's d), and a permutation p-value. Returns null when the groups are too
 * small, or when the gap is not clearly more than chance (see the thresholds above).
 */
export function compareGroups(
  yes: readonly number[],
  no: readonly number[],
  seed = 'x',
): Comparison | null {
  if (yes.length < MIN_GROUP_DAYS || no.length < MIN_GROUP_DAYS) return null
  if (yes.length + no.length < MIN_TOTAL_DAYS) return null
  const my = mean(yes)
  const mn = mean(no)
  const vy = variance(yes, my)
  const vn = variance(no, mn)
  const diff = my - mn
  const se = Math.sqrt(vy / yes.length + vn / no.length)
  const pooled = Math.sqrt(
    ((yes.length - 1) * vy + (no.length - 1) * vn) / (yes.length + no.length - 2),
  )
  if (diff === 0) return null
  // Perfectly even groups have no spread at all; treat that as a very strong (capped) gap.
  const welchT = diff / Math.max(se, 1e-9)
  const strength = Math.max(-10, Math.min(10, diff / Math.max(pooled, 1e-9)))
  if (Math.abs(welchT) < MIN_WELCH_T || Math.abs(strength) < MIN_STRENGTH) return null
  const all = [...yes, ...no]
  const rand = mulberry32(seedOf(seed))
  const ny = yes.length
  let atLeast = 0
  for (let i = 0; i < PERMUTATIONS; i++) {
    for (let j = all.length - 1; j > 0; j--) {
      const k = Math.floor(rand() * (j + 1))
      const tmp = all[j] as number
      all[j] = all[k] as number
      all[k] = tmp
    }
    let sy = 0
    let sn = 0
    for (let j = 0; j < all.length; j++) {
      if (j < ny) sy += all[j] as number
      else sn += all[j] as number
    }
    if (Math.abs(sy / ny - sn / (all.length - ny)) >= Math.abs(diff) - 1e-12) atLeast++
  }
  const p = (atLeast + 1) / (PERMUTATIONS + 1)
  return p < MAX_P ? { diff, strength, welchT, p } : null
}

export interface FindOptions {
  extraFactors?: readonly Factor[]
  extraOutcomes?: readonly Outcome[]
  limit?: number
}

export interface AffectsResult {
  /** Days in the window with any log. */
  trackedDays: number
  findings: Finding[]
}

/** Every factor against every outcome; the strongest few that survive the sample and noise checks. */
export function findInsights(days: readonly DayFacts[], opts: FindOptions = {}): AffectsResult {
  const factors = [...FACTORS, ...(opts.extraFactors ?? [])]
  const outcomes = [...OUTCOMES, ...(opts.extraOutcomes ?? [])]
  const found: Finding[] = []
  if (days.length >= MIN_TOTAL_DAYS) {
    for (const f of factors) {
      for (const o of outcomes) {
        if (f.measures === o.measures) continue
        const yes: number[] = []
        const no: number[] = []
        for (const d of days) {
          const g = f.test(d)
          const v = o.value(d)
          if (g === null || v === null) continue
          ;(g ? yes : no).push(v)
        }
        const c = compareGroups(yes, no, `${f.id}|${o.id}`)
        if (!c || Math.abs(c.diff) < o.minDiff) continue
        const clause = o.clause(Math.abs(c.diff), c.diff > 0)
        if (!clause) continue
        found.push({
          id: `${f.id}:${o.id}`,
          factorId: f.id,
          outcomeId: o.id,
          sentence: `${f.lead}, ${clause}.`,
          higher: c.diff > 0,
          diff: Math.abs(c.diff),
          strength: Math.abs(c.strength),
          p: c.p,
          yes: { label: f.yes, n: yes.length, mean: mean(yes), text: o.format(mean(yes)) },
          no: { label: f.no, n: no.length, mean: mean(no), text: o.format(mean(no)) },
        })
      }
    }
  }
  // Sleep to energy and energy to sleep are one pattern seen from both sides: keep one, preferring
  // the direction where the factor is something the person does.
  const behaviour = new Map(factors.map((f) => [f.id, f.behaviour === true]))
  const measuresOf = new Map(factors.map((f) => [f.id, f.measures]))
  const outcomeMeasures = new Map(outcomes.map((o) => [o.id, o.measures]))
  const pairs = new Map<string, Finding>()
  for (const f of found) {
    const pair = [measuresOf.get(f.factorId), outcomeMeasures.get(f.outcomeId)].sort().join('|')
    const have = pairs.get(pair)
    const mine = behaviour.get(f.factorId) ?? false
    const theirs = have ? (behaviour.get(have.factorId) ?? false) : false
    const better = !have || (mine !== theirs ? mine : f.strength > have.strength)
    if (better) pairs.set(pair, f)
  }
  found.splice(0, found.length, ...pairs.values())
  found.sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id))
  const perFactor = new Map<string, number>()
  const top: Finding[] = []
  for (const f of found) {
    const n = perFactor.get(f.factorId) ?? 0
    if (n >= MAX_PER_FACTOR) continue
    perFactor.set(f.factorId, n + 1)
    top.push(f)
    if (top.length >= (opts.limit ?? MAX_FINDINGS)) break
  }
  return { trackedDays: days.length, findings: top }
}

/** Convenience for the UI and the recap: build the days, add the person's bad habits, find. */
export function insightsFor(
  from: DateKey,
  to: DateKey,
  data: AffectsData,
  settings: AffectsSettings,
): AffectsResult {
  return findInsights(buildDays(from, to, data, settings), {
    extraFactors: badHabitFactors(data.badHabits),
  })
}

export const EXPLAINER =
  'We compare your days with and without each thing, using your last 90 days. A finding only shows when there are at least 5 days on each side and the gap is bigger than chance would likely give. It shows a pattern, not a cause.'
