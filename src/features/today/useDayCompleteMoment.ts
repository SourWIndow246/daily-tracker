import { useEffect, useState } from 'react'
import { success } from '@/core/haptics'
import { useToast } from '@/ui/Toast'

export interface DayCompleteState {
  complete: boolean
  isToday: boolean
  /** The selected day. When both states carry one it must be the same day. */
  date?: string
}

/**
 * True only for a change from "not complete" to "complete" while today stays selected, on the
 * same day. The first render (`prev` null) never counts, so opening the app on a finished day
 * stays quiet, and neither does arriving at a finished today from another day.
 */
export function dayBecameComplete(prev: DayCompleteState | null, next: DayCompleteState): boolean {
  return (
    prev !== null &&
    prev.date === next.date &&
    prev.isToday &&
    next.isToday &&
    !prev.complete &&
    next.complete
  )
}

/** Days already celebrated this session, so un-ticking and re-ticking stays quiet. */
const celebratedDays = new Set<string>()

/** Test hook: forget which days were celebrated. */
export function resetDayCompleteMoments() {
  celebratedDays.clear()
}

/**
 * Peak-end: the moment the last thing for today gets done, mark it once (a success haptic and a
 * short toast) and return `celebrate` for about a second so the day ring can play its celebration. Only a change
 * from "not complete" to "complete" while today stays selected counts: opening the app on an
 * already finished day, switching back to a finished today, or re-completing a day already
 * celebrated this session does not fire it.
 *
 * `settled` is false while the inputs still partly belong to the previously selected `date`;
 * nothing is read from them then.
 */
export function useDayCompleteMoment(
  isToday: boolean,
  ratio: number,
  total: number,
  date?: string,
  settled = true,
): boolean {
  const { toast } = useToast()
  const complete = isToday && total > 0 && ratio >= 1
  const [seen, setSeen] = useState<DayCompleteState | null>(null)
  const [celebrate, setCelebrate] = useState(false)

  // Compared while rendering (not in an effect) against the last settled state.
  if (settled) {
    const next = { complete, isToday, date }
    if (!seen || seen.complete !== complete || seen.isToday !== isToday || seen.date !== date) {
      setSeen(next)
      if (dayBecameComplete(seen, next) && !celebratedDays.has(date ?? '')) setCelebrate(true)
    }
  }

  // Runs once per celebration: the mark, then its own timer, so a change of day or completion
  // can never strand `celebrate` at true.
  useEffect(() => {
    if (!celebrate) return undefined
    celebratedDays.add(date ?? '')
    success()
    toast({ message: 'Day complete. Nicely done.', tone: 'success' })
    const id = setTimeout(() => setCelebrate(false), 1200)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate])

  return celebrate
}
