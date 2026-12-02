import { useEffect } from 'react'
import { importPhoneSteps } from './phoneSteps'

export function PhoneStepEvents() {
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden)
        void importPhoneSteps()?.catch(() => {
          // Native totals remain pending and will be retried on the next refresh.
        })
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, 10000)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [])
  return null
}
