import { useEffect, useState } from 'react'
import { Button } from '@/ui/Button'
import { phoneSteps } from './phoneSteps'

export function PhoneStepControl() {
  const [status, setStatus] = useState<{ available: boolean; enabled: boolean }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let mounted = true
    const refresh = () => {
      if (!document.hidden)
        void phoneSteps
          .status()
          .then((value) => {
            if (mounted) setStatus(value)
          })
          .catch(() => {
            if (mounted) setError('Could not read the phone step sensor.')
          })
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, 5000)
    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [])

  async function toggle() {
    if (!status) return
    setBusy(true)
    setError('')
    try {
      if (status.enabled) await phoneSteps.stop()
      else await phoneSteps.start()
      setStatus(await phoneSteps.status())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change step tracking.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Phone step tracking" className="flex flex-col items-start gap-2">
      <h3 className="text-sm font-medium">Phone step tracking</h3>
      {status &&
        (status.available ? (
          <>
            <p className="text-sm text-ink-muted">
              Count steps while you carry this phone, even with the screen off. See your total on
              Today.
            </p>
            <Button variant="secondary" disabled={busy} onClick={() => void toggle()}>
              {status.enabled ? 'Stop counting steps' : 'Start counting steps'}
            </Button>
          </>
        ) : (
          <p>This phone has no supported step sensor.</p>
        ))}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
