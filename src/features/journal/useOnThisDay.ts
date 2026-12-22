import { useRowsInRange } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { LOOKBACKS, onThisDay, sameDayBack, type OnThisDayItem } from './onThisDay.logic'

/** Entries written on this date 1 month, 6 months and 1 year ago. `[]` when none, `undefined` while loading. */
export function useOnThisDay(date: DateKey): OnThisDayItem[] | undefined {
  const a = sameDayBack(date, LOOKBACKS[0].months)
  const b = sameDayBack(date, LOOKBACKS[1].months)
  const c = sameDayBack(date, LOOKBACKS[2].months)
  const ra = useRowsInRange('journal', a, a)
  const rb = useRowsInRange('journal', b, b)
  const rc = useRowsInRange('journal', c, c)
  if (!ra || !rb || !rc) return undefined
  return onThisDay(date, [...ra, ...rb, ...rc])
}
