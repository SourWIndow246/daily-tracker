import { useCallback, useEffect, useMemo, useState } from 'react'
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

/** Today's key, refreshed at local midnight and when the app is shown again. */
function useTodayKey(): DateKey {
  const [today, setToday] = useState(todayKey)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => setToday(todayKey())
    const schedule = () => {
      const n = new Date()
      const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1)
      timer = setTimeout(
        () => {
          refresh()
          schedule()
        },
        next.getTime() - n.getTime() + 50,
      )
    }
    const onVisibility = () => {
      if (document.hidden) return
      refresh()
      clearTimeout(timer)
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  return today
}

/** Reads and writes the `?date=` query param. Must be used inside a Router. */
export function useSelectedDate(): SelectedDate {
  const [params, setParams] = useSearchParams()
  const raw = params.get('date')
  const today = useTodayKey()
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
