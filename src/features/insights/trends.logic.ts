import { rangeKeys } from '@/core/dates'
import type { DateKey } from '@/core/types'
import type { DateRange, InsightData, InsightSettings } from './insights.logic'
import { partsMap } from './insights.logic'

export interface DayValue {
  date: DateKey
  value: number
}

/** Daily habit completion as a whole percent, for days that have daily habits due. */
export function habitCompletionByDay(
  range: DateRange,
  data: InsightData,
  settings: InsightSettings,
): DayValue[] {
  const parts = partsMap(range, data, settings)
  return Object.entries(parts)
    .flatMap(([date, p]) =>
      p.habits === undefined ? [] : [{ date, value: Math.round(p.habits * 100) }],
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Total spend per day in minor units, only days with spending, oldest first. */
export function spendByDay(range: DateRange, data: InsightData): DayValue[] {
  const totals = new Map<DateKey, number>()
  for (const e of data.expenses) {
    if (e.deletedAt !== null || e.date < range.from || e.date > range.to) continue
    totals.set(e.date, (totals.get(e.date) ?? 0) + e.amount)
  }
  return rangeKeys(range.from, range.to).flatMap((date) => {
    const value = totals.get(date)
    return value === undefined ? [] : [{ date, value }]
  })
}
