import type { DateKey } from './types'

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

const pad = (n: number): string => String(n).padStart(2, '0')

/** Local calendar date of `d` as 'YYYY-MM-DD'. Never goes through UTC. */
export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Local midnight of a date key. Throws on malformed or impossible dates. */
export function fromKey(k: DateKey): Date {
  const m = KEY_RE.exec(k)
  if (!m) throw new Error(`Invalid date key: ${k}`)
  const y = Number(m[1])
  const mo = Number(m[2])
  const day = Number(m[3])
  const d = new Date(y, mo - 1, day)
  if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) {
    throw new Error(`Invalid date key: ${k}`)
  }
  return d
}

export function todayKey(): DateKey {
  return toKey(new Date())
}

/** Calendar-day arithmetic via setDate, so DST changes never shift the result. */
export function addDays(k: DateKey, n: number): DateKey {
  const d = fromKey(k)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

/** Inclusive list of keys from `from` to `to`; empty when from > to. */
export function rangeKeys(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = []
  const d = fromKey(from)
  const end = fromKey(to)
  while (d <= end) {
    out.push(toKey(d))
    d.setDate(d.getDate() + 1)
  }
  return out
}

export function weekRange(k: DateKey, weekStartsOn: 0 | 1): { from: DateKey; to: DateKey } {
  const dow = fromKey(k).getDay()
  const offset = (dow - weekStartsOn + 7) % 7
  const from = addDays(k, -offset)
  return { from, to: addDays(from, 6) }
}

export function monthRange(k: DateKey): { from: DateKey; to: DateKey } {
  const d = fromKey(k)
  const first = new Date(d.getFullYear(), d.getMonth(), 1)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return { from: toKey(first), to: toKey(last) }
}

function minutesOf(t: string): number {
  const m = TIME_RE.exec(t)
  if (!m) throw new Error(`Invalid time (expected HH:mm): ${t}`)
  return Number(m[1]) * 60 + Number(m[2])
}

/** Hours from bed time to wake time, wrapping past midnight. Equal times count as 0. */
export function hoursBetween(bed: string, wake: string): number {
  const b = minutesOf(bed)
  const w = minutesOf(wake)
  const minutes = w >= b ? w - b : w + 24 * 60 - b
  return Math.round((minutes / 60) * 100) / 100
}
