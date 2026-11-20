import { useEffect, useRef, useState } from 'react'
import { success } from '@/core/haptics'
import { useToast } from '@/ui/Toast'

/**
 * Peak-end: the moment the last thing for today gets done, mark it once (a success haptic and a
 * short toast) and return `celebrate` for about a second so the day ring can pulse. Only a change
 * from "not complete" to "complete" while today stays selected counts: opening the app on an
 * already finished day, or switching back to a finished today, does not fire it again.
 */
export function useDayCompleteMoment(isToday: boolean, ratio: number, total: number): boolean {
  const { toast } = useToast()
  const complete = isToday && total > 0 && ratio >= 1
  const prev = useRef<{ complete: boolean; isToday: boolean } | null>(null)
  const [celebrate, setCelebrate] = useState(false)

  useEffect(() => {
    const was = prev.current
    prev.current = { complete, isToday }
    const finishedNow = was !== null && was.isToday && isToday && !was.complete && complete
    if (!finishedNow) return undefined
    success()
    toast({ message: 'Day complete. Nicely done.', tone: 'success' })
    setCelebrate(true)
    const id = setTimeout(() => setCelebrate(false), 1200)
    return () => clearTimeout(id)
  }, [complete, isToday, toast])

  return celebrate
}
