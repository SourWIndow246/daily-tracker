import { useCallback, useMemo } from 'react'
import { create, update, useRows } from '@/core/repo'
import type { DateKey, MedLog, Medication } from '@/core/types'
import { normalizeTimes, type MedInput } from './meds.logic'

/** Live medicines sorted by `order`; `undefined` while loading. Includes archived ones. */
export function useMeds(): Medication[] | undefined {
  const rows = useRows('medications')
  return useMemo(() => rows && [...rows].sort((a, b) => a.order - b.order), [rows])
}

/** Every live dose log (single-user data, small). */
export function useMedLogs(): MedLog[] | undefined {
  return useRows('medLogs')
}

const inFlight = new Set<string>()

/**
 * Set whether a dose was taken, keeping exactly one log per medication+date+slot. Duplicates (e.g.
 * from sync) are all brought to the same value, and taps while a write for the same dose is still
 * running are ignored so a rapid double tap cannot create twins.
 */
export async function setTaken(
  medicationId: string,
  date: DateKey,
  slot: number,
  taken: boolean,
  logs: readonly MedLog[],
): Promise<void> {
  const key = `${medicationId}|${date}|${slot}`
  if (inFlight.has(key)) return
  inFlight.add(key)
  try {
    const existing = logs.filter(
      (l) => l.medicationId === medicationId && l.date === date && l.slot === slot,
    )
    if (existing.length === 0) {
      if (taken) await create('medLogs', { medicationId, date, slot, taken })
    } else await Promise.all(existing.map((l) => update('medLogs', l.id, { taken })))
  } finally {
    inFlight.delete(key)
  }
}

/** Callback bound to the current logs. */
export function useSetTaken(logs: readonly MedLog[] | undefined) {
  return useCallback(
    (medicationId: string, date: DateKey, slot: number, taken: boolean) =>
      setTaken(medicationId, date, slot, taken, logs ?? []),
    [logs],
  )
}

/** Create a medicine at the end of the list. */
export async function addMed(input: MedInput, meds: readonly Medication[]) {
  const dose = input.dose.trim()
  const note = input.note.trim()
  const order = meds.reduce((m, x) => Math.max(m, x.order + 1), 0)
  return create('medications', {
    name: input.name.trim(),
    ...(dose ? { dose } : {}),
    times: normalizeTimes(input.times),
    ...(note ? { note } : {}),
    archived: false,
    order,
  })
}

/**
 * Save the edits. A log's slot is an index into `times`, so when the times change the logs follow
 * their time of day (08:00 stays 08:00 after a new 07:00 is added). When the number of times is
 * unchanged, an edited time inherits the logs of the time it replaced (09:00 -> 09:30 stays
 * "taken"). Logs of a removed time are kept, never deleted; one that would now sit on another
 * dose's slot is marked not taken so it cannot count for that dose.
 */
export async function saveMed(med: Medication, input: MedInput, logs: readonly MedLog[]) {
  const dose = input.dose.trim()
  const note = input.note.trim()
  const times = normalizeTimes(input.times)
  await update('medications', med.id, {
    name: input.name.trim(),
    dose: dose || undefined,
    times,
    note: note || undefined,
  })
  if (times.join() === med.times.join()) return
  const target = new Map<number, number>()
  med.times.forEach((t, slot) => {
    const at = times.indexOf(t)
    if (at !== -1) target.set(slot, at)
  })
  if (times.length === med.times.length) {
    const used = new Set(target.values())
    const free = times.map((_, i) => i).filter((i) => !used.has(i))
    med.times.forEach((_, slot) => {
      if (target.has(slot)) return
      const next = free.shift()
      if (next !== undefined) target.set(slot, next)
    })
  }
  await Promise.all(
    logs
      .filter((l) => l.medicationId === med.id)
      .map((l) => {
        const at = target.get(l.slot)
        if (at === undefined) {
          return l.taken && l.slot < times.length
            ? update('medLogs', l.id, { taken: false })
            : undefined
        }
        return at === l.slot ? undefined : update('medLogs', l.id, { slot: at })
      }),
  )
}

/** Move an active medicine one slot up (-1) or down (+1) by renumbering `order` for the list. */
export async function moveMed(
  active: readonly Medication[],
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
    next.flatMap((m, i) => (m.order === i ? [] : [update('medications', m.id, { order: i })])),
  )
}
