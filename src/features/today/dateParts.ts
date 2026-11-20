import { fromKey } from '@/core/dates'
import type { DateKey } from '@/core/types'

export interface DateParts {
  weekday: string
  monthDay: string
  year: string
}

export function dateParts(date: DateKey): DateParts {
  const d = fromKey(date)
  return {
    weekday: d.toLocaleDateString(undefined, { weekday: 'long' }),
    monthDay: d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' }),
    year: String(d.getFullYear()),
  }
}
