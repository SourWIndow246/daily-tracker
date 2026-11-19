import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { fromKey, todayKey } from '@/core/dates'
import type { DateKey } from '@/core/types'

function validKey(raw: string | null): raw is DateKey {
  if (!raw) return false
  try {
    fromKey(raw)
    return true
  } catch {
    return false
  }
}

export interface SelectedDate {
  /** The day being viewed/logged: `?date=YYYY-MM-DD` when valid, otherwise today. */
  date: DateKey
  /** Changes the day. Picking today removes the param so URLs stay clean. */
  setDate: (date: DateKey) => void
  isToday: boolean
}

/** Reads and writes the `?date=` query param. Must be used inside a Router. */
export function useSelectedDate(): SelectedDate {
  const [params, setParams] = useSearchParams()
  const raw = params.get('date')
  const today = todayKey()
  const date = validKey(raw) ? raw : today

  const setDate = useCallback(
    (next: DateKey) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (next === todayKey()) p.delete('date')
          else p.set('date', next)
          return p
        },
        { replace: true },
      )
    },
    [setParams],
  )

  return useMemo(() => ({ date, setDate, isToday: date === today }), [date, setDate, today])
}
