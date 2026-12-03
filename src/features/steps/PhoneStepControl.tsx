import { useState } from 'react'
import { Button } from '@/ui/Button'
import { phoneSteps, refreshPhoneSteps, supportsPhoneSteps, usePhoneStepStatus } from './phoneSteps'

export function PhoneStepControl() {
  const status = usePhoneStepStatus()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!supportsPhoneSteps()) return null

  async function toggle() {
    if (!status || status === 'error') return
    setBusy(true)
    setError('')
    try {
      if (status.enabled) await phoneSteps.stop()
      else await phoneSteps.start()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change step tracking.')
    } finally {
      await refreshPhoneSteps().catch(() => undefined)
      setBusy(false)
    }
  }

  return (
    <section aria-label="Phone step tracking" className="flex flex-col items-start gap-2">
      <h3 className="text-sm font-medium">Phone step tracking</h3>
      {status === undefined && (
        <p className="text-sm text-ink-muted" role="status">
          Checking the phone step sensor…
        </p>
      )}
      {status === 'error' && (
        <p className="text-sm text-ink-muted" role="alert">
          Could not read the phone step sensor.
        </p>
      )}
      {typeof status === 'object' &&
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
          <p className="text-sm text-ink-muted">This phone has no supported step sensor.</p>
        ))}
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
