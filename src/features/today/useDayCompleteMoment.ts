import { useEffect, useRef, useState } from 'react'
import { success } from '@/core/haptics'
import { useToast } from '@/ui/Toast'

export interface DayCompleteState {
  complete: boolean
  isToday: boolean
}

/**
 * True only for a change from "not complete" to "complete" while today stays selected. The first
 * render (`prev` null) never counts, so opening the app on a finished day stays quiet.
 */
export function dayBecameComplete(prev: DayCompleteState | null, next: DayCompleteState): boolean {
  return prev !== null && prev.isToday && next.isToday && !prev.complete && next.complete
}

/**
 * Peak-end: the moment the last thing for today gets done, mark it once (a success haptic and a
 * short toast) and return `celebrate` for about a second so the day ring can play its celebration. Only a change
 * from "not complete" to "complete" while today stays selected counts: opening the app on an
 * already finished day, or switching back to a finished today, does not fire it again.
 */
export function useDayCompleteMoment(isToday: boolean, ratio: number, total: number): boolean {
  const { toast } = useToast()
  const complete = isToday && total > 0 && ratio >= 1
  const prev = useRef<DayCompleteState | null>(null)
  const [celebrate, setCelebrate] = useState(false)

  useEffect(() => {
    const was = prev.current
    prev.current = { complete, isToday }
    const finishedNow = dayBecameComplete(was, { complete, isToday })
    if (!finishedNow) return undefined
    success()
    toast({ message: 'Day complete. Nicely done.', tone: 'success' })
    setCelebrate(true)
    const id = setTimeout(() => setCelebrate(false), 1200)
    return () => clearTimeout(id)
  }, [complete, isToday, toast])

  return celebrate
}
