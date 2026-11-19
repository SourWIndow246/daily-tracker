import { useMemo } from 'react'
import { format } from 'date-fns'
import { addDays, fromKey, todayKey } from '@/core/dates'
import type { DateKey } from '@/core/types'

export const dayLabel = (key: DateKey): string => format(fromKey(key), 'd MMM')

/** Inclusive window ending today: 7 days means today and the 6 before it. */
export function lastDays(
  days: number,
  today: DateKey = todayKey(),
): { from: DateKey; to: DateKey } {
  return { from: addDays(today, -(days - 1)), to: today }
}

export function useLastDays(days: number): { from: DateKey; to: DateKey } {
  const today = todayKey()
  return useMemo(() => lastDays(days, today), [days, today])
}

export const byDateAsc = <T extends { date: DateKey }>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => a.date.localeCompare(b.date))
