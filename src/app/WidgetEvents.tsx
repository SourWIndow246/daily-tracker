import { useEffect } from 'react'

/**
 * Keeps the Android home-screen widget current (see widgetSync.ts). Renders nothing; mounted only
 * inside the native app, and the code is loaded lazily so the web bundle never carries it.
 */
export function WidgetEvents() {
  useEffect(() => {
    let cancelled = false
    let stop: (() => void) | undefined
    void import('./widgetSync')
      .then((m) => m.startNativeWidgetSync())
      .then((off) => {
        if (cancelled) off()
        else stop = off
      })
      .catch(() => {})
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])
  return null
}
