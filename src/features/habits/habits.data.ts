import { useCallback, useMemo } from 'react'
import { db } from '@/core/db'
import { create, update, useRows } from '@/core/repo'
import type { DateKey, Habit, HabitLog } from '@/core/types'
import { countOnDay, countPatch } from './habits.count'

/** Live habits sorted by `order`; `undefined` while loading. Includes archived ones. */
export function useHabits(): Habit[] | undefined {
  const rows = useRows('habits')
  return useMemo(() => rows && [...rows].sort((a, b) => a.order - b.order), [rows])
}

/** Every live habit log (single-user data, small). */
export function useHabitLogs(): HabitLog[] | undefined {
  return useRows('habitLogs')
}

const inFlight = new Set<string>()

/**
 * Set a habit's done state for a day, keeping exactly one log per habit+day.
 * Duplicate logs (e.g. from sync) are all brought to the same value. Taps while a write for the
 * same habit+day is still running are ignored so rapid double taps cannot create twins.
 */
export async function setHabitDone(
  habitId: string,
  date: DateKey,
  done: boolean,
  logs: readonly HabitLog[],
): Promise<void> {
  const key = `${habitId}|${date}`
  if (inFlight.has(key)) return
  inFlight.add(key)
  try {
    const existing = logs.filter((l) => l.habitId === habitId && l.date === date)
    if (existing.length === 0) await create('habitLogs', { habitId, date, done })
    else {
      // Doing it clears a rest day on the same day; undoing it leaves the day plain.
      const patch = done ? { done, skipped: false } : { done }
      await Promise.all(existing.map((l) => update('habitLogs', l.id, patch)))
    }
  } finally {
    inFlight.delete(key)
  }
}

/**
 * Mark (or un-mark) a one-off rest day for a habit: neither done nor missed. Keeps one log per
 * habit+day like `setHabitDone`; resting a day clears `done`.
 */
export async function setHabitSkipped(
  habitId: string,
  date: DateKey,
  skipped: boolean,
  logs: readonly HabitLog[],
): Promise<void> {
  const key = `${habitId}|${date}`
  if (inFlight.has(key)) return
  inFlight.add(key)
  try {
    const existing = logs.filter((l) => l.habitId === habitId && l.date === date)
    // Built apart from the calls so the log fields can be added to the data model separately.
    const patch = skipped ? { done: false, skipped, count: 0 } : { done: false, skipped }
    if (existing.length === 0) {
      if (skipped) await create('habitLogs', { habitId, date, ...patch })
    } else await Promise.all(existing.map((l) => update('habitLogs', l.id, patch)))
  } finally {
    inFlight.delete(key)
  }
}

export function useSetHabitSkipped(logs: readonly HabitLog[] | undefined) {
  return useCallback(
    (habitId: string, date: DateKey, skipped: boolean) =>
      setHabitSkipped(habitId, date, skipped, logs ?? []),
    [logs],
  )
}

/** Callback bound to the current logs. */
export function useSetHabitDone(logs: readonly HabitLog[] | undefined) {
  return useCallback(
    (habitId: string, date: DateKey, done: boolean) =>
      setHabitDone(habitId, date, done, logs ?? []),
    [logs],
  )
}

/** Move an active habit one slot up (-1) or down (+1) by renumbering `order` for the list. */
export async function moveHabit(
  active: readonly Habit[],
  index: number,
  dir: -1 | 1,
): Promise<void> {
  const target = index + dir
  if (target < 0 || target >= active.length) return
  const next = [...active]
  const [moved] = next.splice(index, 1)
  if (!moved) return
  next.splice(target, 0, moved)
  await Promise.all(
    next.flatMap((h, i) => (h.order === i ? [] : [update('habits', h.id, { order: i })])),
  )
}

// ---- Count habits ----

/** Writes for one habit+day run one after another, so rapid taps neither drop nor duplicate. */
const countQueue = new Map<string, Promise<unknown>>()

/**
 * Change a count habit's progress for a day. `next` receives the latest stored count (read inside
 * the queue, so back-to-back taps build on each other) and returns the new one; `done` is always
 * set to `count >= target`. Keeps exactly one log per habit+day.
 */
export function writeHabitCount(
  habit: { id: string; target: number },
  date: DateKey,
  next: (current: number) => number,
): Promise<number> {
  const key = `${habit.id}|${date}`
  const run = async (): Promise<number> => {
    const existing = (
      await db.habitLogs.where('[habitId+date]').equals([habit.id, date]).toArray()
    ).filter((l) => l.deletedAt === null)
    const current = countOnDay(habit, existing, date)
    const counted = countPatch(next(current), habit.target)
    // Finishing the day makes it an ordinary done day, never a rest day.
    const patch = counted.done ? { ...counted, skipped: false } : counted
    if (existing.length === 0) await create('habitLogs', { habitId: habit.id, date, ...patch })
    else await Promise.all(existing.map((l) => update('habitLogs', l.id, patch)))
    return counted.count
  }
  const prev = countQueue.get(key) ?? Promise.resolve()
  const p = prev.then(run, run)
  countQueue.set(key, p)
  const clear = () => {
    if (countQueue.get(key) === p) countQueue.delete(key)
  }
  void p.then(clear, clear)
  return p
}

/** Add (or subtract, when negative) `delta` to the day's count. */
export const addHabitCount = (
  habit: { id: string; target: number },
  date: DateKey,
  delta: number,
): Promise<number> => writeHabitCount(habit, date, (c) => c + delta)

/** Set the day's count outright. */
export const setHabitCount = (
  habit: { id: string; target: number },
  date: DateKey,
  count: number,
): Promise<number> => writeHabitCount(habit, date, () => count)

/**
 * After the target changes, re-decide `done` for `date` (today) only; past days keep what they
 * were. A log with no count (a day ticked before the habit tracked a number) is left alone.
 */
export async function reevaluateDay(
  habitId: string,
  date: DateKey,
  newTarget: number,
): Promise<void> {
  const key = `${habitId}|${date}`
  const prev = countQueue.get(key) ?? Promise.resolve()
  const run = async () => {
    const logs = (
      await db.habitLogs.where('[habitId+date]').equals([habitId, date]).toArray()
    ).filter((l) => l.deletedAt === null)
    await Promise.all(
      logs.flatMap((l) => {
        const count = l.count
        return count === undefined ? [] : [update('habitLogs', l.id, { done: count >= newTarget })]
      }),
    )
  }
  const p = prev.then(run, run)
  countQueue.set(key, p)
  await p
}
