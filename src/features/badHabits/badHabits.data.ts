import { useCallback, useMemo } from 'react'
import { create, update, useRows } from '@/core/repo'
import type { BadHabit, BadHabitLog, DateKey } from '@/core/types'

/** Live bad habits sorted by `order`; `undefined` while loading. Includes archived ones. */
export function useBadHabits(): BadHabit[] | undefined {
  const rows = useRows('badHabits')
  return useMemo(() => rows && [...rows].sort((a, b) => a.order - b.order), [rows])
}

/** Every live bad-habit log (single-user data, small). */
export function useBadHabitLogs(): BadHabitLog[] | undefined {
  return useRows('badHabitLogs')
}

const inFlight = new Set<string>()

/**
 * Set a habit's clean state for a day, keeping exactly one log per habit+day. Duplicate logs (e.g. from
 * sync) are all brought to the same value, and taps while a write for the same habit+day is still
 * running are ignored so a rapid double tap cannot create twins.
 */
export async function setClean(
  badHabitId: string,
  date: DateKey,
  clean: boolean,
  logs: readonly BadHabitLog[],
): Promise<void> {
  const key = `${badHabitId}|${date}`
  if (inFlight.has(key)) return
  inFlight.add(key)
  try {
    const existing = logs.filter((l) => l.badHabitId === badHabitId && l.date === date)
    if (existing.length === 0) {
      // Nothing to undo when the day was never logged.
      if (clean) await create('badHabitLogs', { badHabitId, date, clean })
    } else await Promise.all(existing.map((l) => update('badHabitLogs', l.id, { clean })))
  } finally {
    inFlight.delete(key)
  }
}

/** Callback bound to the current logs. */
export function useSetClean(logs: readonly BadHabitLog[] | undefined) {
  return useCallback(
    (badHabitId: string, date: DateKey, clean: boolean) =>
      setClean(badHabitId, date, clean, logs ?? []),
    [logs],
  )
}

export interface BadHabitInput {
  name: string
  note: string
}

/** Create a bad habit at the end of the list. */
export async function addBadHabit(input: BadHabitInput, habits: readonly BadHabit[]) {
  const note = input.note.trim()
  const order = habits.reduce((m, h) => Math.max(m, h.order + 1), 0)
  return create('badHabits', {
    name: input.name.trim(),
    ...(note ? { note } : {}),
    archived: false,
    order,
  })
}

/** Save name and note; a cleared note is really cleared. */
export async function saveBadHabit(habit: BadHabit, input: BadHabitInput) {
  const note = input.note.trim()
  await update('badHabits', habit.id, {
    name: input.name.trim(),
    note: note || undefined,
  })
}

/** Move an active bad habit one slot up (-1) or down (+1) by renumbering `order` for the list. */
export async function moveBadHabit(
  active: readonly BadHabit[],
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
    next.flatMap((h, i) => (h.order === i ? [] : [update('badHabits', h.id, { order: i })])),
  )
}
