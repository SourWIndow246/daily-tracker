import { useEffect } from 'react'

/**
 * Posts due recurring expenses (see features/money/recurring.data.ts). Renders nothing; the code
 * loads a moment after start so it stays off the critical path.
 */
export function RecurringPoster() {
  useEffect(() => {
    let cancelled = false
    let stop: (() => void) | undefined
    const t = setTimeout(() => {
      void import('@/features/money/recurring.data')
        .then((m) => {
          if (cancelled) return
          stop = m.startRecurringPosting()
        })
        .catch(() => {})
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(t)
      stop?.()
    }
  }, [])
  return null
}
