import type { DateKey } from '@/core/types'

/** 'YYYY-MM' */
export type MonthKey = string

/** The fields of a recurring expense the planner needs. Structural, so core rows fit. */
export interface RecurringLike {
  id: string
  amount: number
  category: string
  note?: string
  dayOfMonth: number
  startMonth: MonthKey
  active: boolean
  deletedAt?: number | null
}

/** The fields of an expense the planner needs. Pass soft-deleted rows too. */
export interface PostedLike {
  id: string
  date: DateKey
  createdAt: number
  recurringId?: string | null
  deletedAt?: number | null
}

export interface PlannedPost {
  recurringId: string
  month: MonthKey
  date: DateKey
}

const pad = (n: number): string => String(n).padStart(2, '0')

export const monthOf = (date: DateKey): MonthKey => date.slice(0, 7)

function parseMonth(m: MonthKey): { y: number; mo: number } {
  return { y: Number(m.slice(0, 4)), mo: Number(m.slice(5, 7)) }
}

export function addMonths(m: MonthKey, n: number): MonthKey {
  const { y, mo } = parseMonth(m)
  const idx = y * 12 + (mo - 1) + n
  return `${String(Math.floor(idx / 12)).padStart(4, '0')}-${pad((idx % 12) + 1)}`
}

export function daysInMonth(m: MonthKey): number {
  const { y, mo } = parseMonth(m)
  return new Date(y, mo, 0).getDate()
}

/** The day a recurring expense lands in `month`: its day, or the month's last day when shorter. */
export function postingDate(month: MonthKey, dayOfMonth: number): DateKey {
  return `${month}-${pad(Math.min(Math.max(1, dayOfMonth), daysInMonth(month)))}`
}

/** Months from `from` to `to` inclusive; empty when from > to. */
function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = []
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m)
  return out
}

/** Every recurring+month pair that already has an expense row, soft-deleted ones included. */
function postedIndex(expenses: readonly PostedLike[]): Map<string, Set<MonthKey>> {
  const idx = new Map<string, Set<MonthKey>>()
  for (const e of expenses) {
    if (!e.recurringId) continue
    const set = idx.get(e.recurringId) ?? new Set<MonthKey>()
    set.add(monthOf(e.date))
    idx.set(e.recurringId, set)
  }
  return idx
}

/** Catch-up never reaches further back than this many months before the current one. */
export const MAX_CATCHUP_MONTHS = 12

/** The earliest month a catch-up may post into. */
export function catchUpStart(today: DateKey): MonthKey {
  return addMonths(monthOf(today), -MAX_CATCHUP_MONTHS)
}

/**
 * The first month the cap left out, when this recurring started before the catch-up window and
 * never posted anything older. Null otherwise. Drives a quiet "older months were not added" note.
 */
export function catchUpCappedBefore(
  r: RecurringLike,
  expenses: readonly PostedLike[],
  today: DateKey,
): MonthKey | null {
  const earliest = catchUpStart(today)
  if (r.startMonth >= earliest) return null
  const posted = postedIndex(expenses).get(r.id)
  if (posted && [...posted].some((m) => m < earliest)) return null
  return earliest
}

/**
 * What to create right now. For each active recurring expense: every month from
 * max(startMonth, last posted month + 1) up to today's month (never more than MAX_CATCHUP_MONTHS back) whose posting day has arrived,
 * skipping any month that already has a row (a soft-deleted row counts, so a deleted expense
 * stays deleted). Pure and idempotent: feed it the rows after posting and it returns nothing.
 */
export function planPostings(
  recurrings: readonly RecurringLike[],
  expenses: readonly PostedLike[],
  today: DateKey,
): PlannedPost[] {
  const idx = postedIndex(expenses)
  const thisMonth = monthOf(today)
  const out: PlannedPost[] = []
  for (const r of recurrings) {
    if (!r.active || r.deletedAt) continue
    const posted = idx.get(r.id)
    let first = r.startMonth
    if (posted && posted.size > 0) {
      const last = [...posted].sort().at(-1) as MonthKey
      const next = addMonths(last, 1)
      if (next > first) first = next
    }
    const earliest = catchUpStart(today)
    if (first < earliest) first = earliest
    for (const month of monthsBetween(first, thisMonth)) {
      if (posted?.has(month)) continue
      const date = postingDate(month, r.dayOfMonth)
      if (date <= today) out.push({ recurringId: r.id, month, date })
    }
  }
  return out.sort(
    (a, b) => a.date.localeCompare(b.date) || a.recurringId.localeCompare(b.recurringId),
  )
}

/**
 * Duplicates that two devices posting the same month can leave after sync: per recurringId+month
 * keep the earliest-created live expense (id breaks ties) and return the ids of the rest to soft-delete.
 * One made after that month's expense was deleted goes too: its device had not heard of the deletion yet.
 */
export function dedupeRecurringPosts(expenses: readonly PostedLike[]): string[] {
  const groups = new Map<string, PostedLike[]>()
  for (const e of expenses) {
    if (!e.recurringId) continue
    const key = `${e.recurringId}|${monthOf(e.date)}`
    const g = groups.get(key) ?? []
    g.push(e)
    groups.set(key, g)
  }
  const drop: string[] = []
  for (const g of groups.values()) {
    const deletedAt = Math.min(...g.map((e) => e.deletedAt ?? Infinity))
    const live = g
      .filter((e) => !e.deletedAt)
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    const kept = live.find((e) => e.createdAt <= deletedAt)
    for (const e of live) if (e !== kept) drop.push(e.id)
  }
  return drop
}

/** Monthly equivalent of everything active, in minor units. */
export function monthlyRecurringTotal(recurrings: readonly RecurringLike[]): number {
  return recurrings.reduce((s, r) => (r.active && !r.deletedAt ? s + r.amount : s), 0)
}

/**
 * The next date this recurring expense will post: the earliest posting day on or after `today`
 * (and not before startMonth) that has no expense yet. Null when paused.
 */
export function nextPostingDate(
  r: RecurringLike,
  today: DateKey,
  expenses: readonly PostedLike[] = [],
): DateKey | null {
  if (!r.active || r.deletedAt) return null
  const posted = postedIndex(expenses).get(r.id)
  let m = monthOf(today) > r.startMonth ? monthOf(today) : r.startMonth
  for (let i = 0; i < 14; i++, m = addMonths(m, 1)) {
    const d = postingDate(m, r.dayOfMonth)
    if (d >= today && !posted?.has(m)) return d
  }
  return null
}

const ORD_RULES = new Intl.PluralRules('en', { type: 'ordinal' })
const SUFFIX: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' }

/** 1 -> "1st", 22 -> "22nd", 11 -> "11th". */
export function ordinal(n: number): string {
  return `${n}${SUFFIX[ORD_RULES.select(n)] ?? 'th'}`
}

/** "on the 5th". Days 29 to 31 still say so; shorter months land on their last day. */
export function scheduleLabel(dayOfMonth: number): string {
  return `on the ${ordinal(dayOfMonth)}`
}
