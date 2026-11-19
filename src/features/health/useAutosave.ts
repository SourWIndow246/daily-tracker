import { success } from '@/core/haptics'
import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveStatus = 'idle' | 'saved' | 'error'

/**
 * Debounced save. `schedule(value)` waits `delay` ms after the last call; a pending value is
 * flushed on unmount so the last edit is never lost.
 */
export function useAutosave<T>(save: (value: T) => Promise<unknown>, delay = 400) {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const saveRef = useRef(save)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<{ value: T } | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    saveRef.current = save
  })

  const run = useCallback(async () => {
    const p = pending.current
    pending.current = null
    timer.current = null
    if (!p) return
    try {
      await saveRef.current(p.value)
      success()
      if (mounted.current) setStatus('saved')
    } catch {
      if (mounted.current) setStatus('error')
    }
  }, [])

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value }
      setStatus('idle')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void run(), delay)
    },
    [run, delay],
  )

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (timer.current) clearTimeout(timer.current)
      void run()
    }
  }, [run])

  return { schedule, status }
}
