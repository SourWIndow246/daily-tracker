import { useCallback, useMemo } from 'react'
import { create, update, useRows } from '@/core/repo'
import type { DateKey, Habit, HabitLog } from '@/core/types'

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
    const patch = { done: false, skipped }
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
