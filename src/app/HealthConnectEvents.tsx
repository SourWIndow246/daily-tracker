import { useEffect } from 'react'

/**
 * Syncs Health Connect when the Android app starts and each time it comes back to the front.
 * Renders nothing; mounted only inside the native app. The sync code loads lazily, only when
 * Health Connect is connected, and throttles itself to one run per 15 minutes.
 */
export function HealthConnectEvents() {
  useEffect(() => {
    const run = () => {
      void import('@/features/healthConnect/hc.run')
        .then((m) => m.syncIfConnected())
        .catch(() => {})
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    run()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  return null
}
