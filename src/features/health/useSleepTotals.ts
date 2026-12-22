import { useMemo } from 'react'
import { useRowsInRange } from '@/core/repo'
import type { DateKey, SleepLog } from '@/core/types'
import { withNaps } from './naps.logic'

/** Logged nights with that day's naps counted in `hours`. Read-only totals; `undefined` while loading. */
export function useSleepTotals(from: DateKey, to: DateKey): SleepLog[] | undefined {
  const nights = useRowsInRange('sleepLogs', from, to)
  const naps = useRowsInRange('naps', from, to)
  return useMemo(() => (nights && naps ? withNaps(nights, naps) : undefined), [nights, naps])
}
