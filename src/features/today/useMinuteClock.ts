import { useEffect, useState } from 'react'

/**
 * The current time, refreshed once a minute on the minute, and straight away when the tab becomes
 * visible again. `hidden` lets the artwork pause its ambient motion while nobody is looking.
 */
export function useMinuteClock(): { now: Date; hidden: boolean } {
  const [now, setNow] = useState(() => new Date())
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      const t = new Date()
      const wait = 60_000 - (t.getSeconds() * 1000 + t.getMilliseconds()) + 50
      timer = setTimeout(() => {
        if (!document.hidden) setNow(new Date())
        schedule()
      }, wait)
    }
    const onVisibility = () => {
      setHidden(document.hidden)
      if (document.hidden) return
      setNow(new Date())
      if (timer) clearTimeout(timer)
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return { now, hidden }
}
