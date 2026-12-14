import { addDays, rangeKeys } from '@/core/dates'
import type { DateKey } from '@/core/types'

/*
 * Pure logic for the medicine tracker. The shapes are structural: they match the `medications` and
 * `medLogs` tables, so the stored rows can be passed straight in.
 */

export interface MedLike {
  id: string
  name: string
  dose?: string | undefined
  /** 'HH:mm', sorted, one entry per dose per day. The index is the dose's slot. */
  times: readonly string[]
  archived: boolean
  order: number
  note?: string | undefined
  /** When the medicine was added; days before its local date have no doses. */
  createdAt?: number | undefined
}

export interface MedLogLike {
  medicationId: string
  date: DateKey
  slot: number
  taken: boolean
}

/** What the form edits. */
export interface MedInput {
  name: string
  dose: string
  times: string[]
  note: string
}

/** Days in the adherence strip and in the "taken X of Y" line. */
export const STRIP_DAYS = 30
export const MAX_TIMES = 6
export const NAME_MAX = 80
export const DOSE_MAX = 40

/** Ideas shown on the empty state; tapping one fills the name. Placeholders only. */
export const SUGGESTIONS: readonly string[] = ['Vitamin D', 'Iron', 'Multivitamin', 'Omega-3']

/** Times offered, in this order, when a person adds another dose time. */
const TIME_IDEAS: readonly string[] = ['09:00', '13:00', '18:00', '21:00', '07:00', '15:00']

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export const isTime = (t: string): boolean => TIME_RE.test(t)

/** Minutes since midnight for 'HH:mm'; NaN for anything else. */
export function toMinutes(t: string): number {
  const m = TIME_RE.exec(t)
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}

/** '09:00' -> '9:00', '21:30' -> '21:30' (24-hour, no padded hour). */
export function formatTime(t: string): string {
  const m = TIME_RE.exec(t)
  return m ? `${Number(m[1])}:${m[2]}` : t
}

/** Valid, de-duplicated, sorted times, at most MAX_TIMES. */
export function normalizeTimes(times: readonly string[]): string[] {
  return [...new Set(times.filter(isTime))].sort().slice(0, MAX_TIMES)
}

/** A time to prefill when adding another dose: the first idea not already used. */
export function nextTimeIdea(used: readonly string[]): string {
  return TIME_IDEAS.find((t) => !used.includes(t)) ?? '12:00'
}

/** "Vitamin D · 1000 IU" or just the name. */
export const medTitle = (m: Pick<MedLike, 'name' | 'dose'>): string =>
  m.dose ? `${m.name} · ${m.dose}` : m.name

/** Slots that have a live "taken" log for one medication on one day. */
export function takenSlots(
  logs: readonly MedLogLike[],
  medicationId: string,
  date: DateKey,
): Set<number> {
  const out = new Set<number>()
  for (const l of logs) {
    if (l.medicationId === medicationId && l.date === date && l.taken) out.add(l.slot)
  }
  return out
}

export interface Dose {
  /** Stable key: medication id and slot. */
  key: string
  med: MedLike
  slot: number
  time: string
  taken: boolean
  /** The time has passed (today) or the day is over (past days) and the dose was not taken. */
  overdue: boolean
}

/**
 * Every dose due on `date` for the active medications, earliest first (ties keep the person's
 * medication order). `nowMinutes` is the clock time in minutes; it only matters when `date` is today.
 */
export function dosesFor(
  meds: readonly MedLike[],
  logs: readonly MedLogLike[],
  date: DateKey,
  today: DateKey,
  nowMinutes: number,
): Dose[] {
  const out: Dose[] = []
  for (const med of meds) {
    if (med.archived) continue
    if (med.createdAt !== undefined && date < dayOf(med.createdAt)) continue
    const taken = takenSlots(logs, med.id, date)
    med.times.forEach((time, slot) => {
      const isTaken = taken.has(slot)
      const passed = date < today || (date === today && toMinutes(time) < nowMinutes)
      out.push({
        key: `${med.id}:${slot}`,
        med,
        slot,
        time,
        taken: isTaken,
        overdue: !isTaken && passed,
      })
    })
  }
  const order = new Map(meds.map((m, i) => [m.id, i]))
  return out.sort(
    (a, b) =>
      toMinutes(a.time) - toMinutes(b.time) ||
      (order.get(a.med.id) ?? 0) - (order.get(b.med.id) ?? 0),
  )
}

export const allTaken = (doses: readonly Dose[]): boolean =>
  doses.length > 0 && doses.every((d) => d.taken)

/** The earliest dose not yet taken, for the "Log a dose" quick action. */
export const nextDose = (doses: readonly Dose[]): Dose | undefined => doses.find((d) => !d.taken)

export type DayState =
  /** Before the medicine existed, or nothing was due: not counted. */
  'none' | 'full' | 'partial' | 'missed'

export interface StripDay {
  date: DateKey
  taken: number
  due: number
  state: DayState
}

/**
 * The last `days` days oldest to newest for one medication. A dose counts as due once its time has
 * passed (today) or the day is over; a dose taken early counts as due too. Days before `since`
 * (the day the medicine was added) are not counted, so a new medicine does not start with misses.
 */
export function adherenceStrip(
  med: MedLike,
  logs: readonly MedLogLike[],
  today: DateKey,
  nowMinutes: number,
  since?: DateKey,
  days = STRIP_DAYS,
): StripDay[] {
  return rangeKeys(addDays(today, -(days - 1)), today).map((date) => {
    if (since && date < since) return { date, taken: 0, due: 0, state: 'none' as const }
    const taken = takenSlots(logs, med.id, date)
    let due = 0
    let got = 0
    med.times.forEach((time, slot) => {
      const isTaken = taken.has(slot)
      const passed = date < today || toMinutes(time) < nowMinutes
      if (isTaken) {
        due++
        got++
      } else if (passed) due++
    })
    const state: DayState =
      due === 0 ? 'none' : got === due ? 'full' : got === 0 ? 'missed' : 'partial'
    return { date, taken: got, due, state }
  })
}

/** Doses taken and due across a strip. */
export function adherenceTotals(strip: readonly StripDay[]): { taken: number; due: number } {
  return strip.reduce((acc, d) => ({ taken: acc.taken + d.taken, due: acc.due + d.due }), {
    taken: 0,
    due: 0,
  })
}

/** "Taken 52 of 60 doses in the last 30 days", or a calm line when nothing was due yet. */
export function adherenceLine(strip: readonly StripDay[]): string {
  const { taken, due } = adherenceTotals(strip)
  if (due === 0) return 'No doses due yet'
  return `Taken ${taken} of ${due} dose${due === 1 ? '' : 's'} in the last ${strip.length} days`
}

/** "2 of 3 taken today" for the card subtitle. */
export function progressLine(doses: readonly Dose[], date: DateKey, today: DateKey): string {
  const taken = doses.filter((d) => d.taken).length
  return `${taken} of ${doses.length} taken ${date === today ? 'today' : 'that day'}`
}

/** Local date key of a timestamp, used as a medicine's `since` day. */
export function dayOf(ts: number): DateKey {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
