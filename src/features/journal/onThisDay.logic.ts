import { subMonths } from 'date-fns'
import { fromKey, toKey } from '@/core/dates'
import type { DateKey, JournalEntry } from '@/core/types'

/** How far back to look, and what to call it. */
export const LOOKBACKS = [
  { months: 1, label: 'A month ago' },
  { months: 6, label: '6 months ago' },
  { months: 12, label: 'A year ago' },
] as const

/** The same calendar day `months` earlier; a day that does not exist then (Mar 31 to Feb) lands on the month's last day. */
export function sameDayBack(date: DateKey, months: number): DateKey {
  return toKey(subMonths(fromKey(date), months))
}

export interface OnThisDayItem {
  label: string
  date: DateKey
  entry: JournalEntry
}

/** The non-empty entries written 1 month, 6 months and 1 year before `date`, nearest first. */
export function onThisDay(date: DateKey, entries: readonly JournalEntry[]): OnThisDayItem[] {
  const out: OnThisDayItem[] = []
  const seen = new Set<DateKey>()
  for (const { months, label } of LOOKBACKS) {
    const d = sameDayBack(date, months)
    if (seen.has(d)) continue
    const entry = entries.find((e) => e.date === d && e.deletedAt === null && e.body.trim() !== '')
    if (entry) {
      seen.add(d)
      out.push({ label, date: d, entry })
    }
  }
  return out
}
