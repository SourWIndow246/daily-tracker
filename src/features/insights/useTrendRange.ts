import { useCallback, useMemo, useState } from 'react'
import { todayKey } from '@/core/dates'
import { RANGES, type RangeDays } from '@/features/health/constants'
import { lastDays } from '@/features/health/range'
import type { DateRange } from './insights.logic'

const KEY = 'trends.range'

function read(): RangeDays {
  try {
    const n = Number(window.localStorage.getItem(KEY))
    const hit = RANGES.find((r) => r.days === n)
    if (hit) return hit.days
  } catch {
    // Storage can be blocked; fall through to the default.
  }
  return 30
}

/** The one range every Trends view shares. Remembered between visits (UI preference only). */
export function useTrendRange(): {
  days: RangeDays
  range: DateRange
  setDays: (d: RangeDays) => void
} {
  const [days, setState] = useState<RangeDays>(read)
  const today = todayKey()
  const range = useMemo(() => lastDays(days, today), [days, today])
  const setDays = useCallback((d: RangeDays) => {
    setState(d)
    try {
      window.localStorage.setItem(KEY, String(d))
    } catch {
      // Not remembering is fine.
    }
  }, [])
  return { days, range, setDays }
}
