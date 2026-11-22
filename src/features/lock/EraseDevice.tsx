import { useState } from 'react'
import { pauseSync, resumeSync, signOut, useSyncSession } from '@/core/sync'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { wipeLocalData } from '@/features/settings/dataTransfer'

/**
 * "Forgot PIN?": a PIN cannot be recovered, so the only way out is to erase this device and start
 * again. Two steps (read and choose, then type DELETE). Same wipe as Me > Backup and data > Delete,
 * plus signing out, so the signed-in account cannot simply sync everything straight back in.
 * Rendered inside the lock screen because the delete sheet would sit underneath it.
 */
export function EraseDevice({ onBack }: { onBack: () => void }) {
  const { user } = useSyncSession()
  const [step, setStep] = useState<'explain' | 'confirm'>('explain')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  async function erase() {
    setBusy(true)
    setError(undefined)
    await pauseSync() // no sync pass may re-download or re-upload while this runs
    try {
      if (user) await signOut().catch(() => {})
      await wipeLocalData() // clears the settings too, so the lock goes with the data
    } catch {
      setError('Something went wrong and nothing was removed. Try again.')
    } finally {
      resumeSync()
      setBusy(false)
    }
  }

  if (step === 'explain') {
    return (
      <div className="flex w-full flex-col gap-4">
        <h2 className="font-display text-xl font-semibold">Forgot your PIN?</h2>
        <p className="text-sm text-ink-muted">
          Daily keeps only a scrambled copy of your PIN, so it cannot be looked up or reset. The
          only way out is to erase this device&apos;s data and start again.
        </p>
        <p className="text-sm text-ink-muted">
          Anything already synced to your account comes back after you sign in. Anything that was
          never synced is lost.
        </p>
        <div className="flex flex-col gap-1">
          <Button variant="danger" block onClick={() => setStep('confirm')}>
            Erase this device&apos;s data and start again
          </Button>
          <Button variant="ghost" block onClick={onBack}>
            Back to PIN
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <h2 className="font-display text-xl font-semibold">Erase everything on this device?</h2>
      <p className="text-sm text-ink-muted">
        Every habit, log, task, entry and setting on this phone will be removed
        {user ? ', and you will be signed out' : ''}. This cannot be undone.
      </p>
      <Field label="Type DELETE to confirm" error={error}>
        {(p) => (
          <TextInput
            {...p}
            value={typed}
            autoComplete="off"
            autoCapitalize="characters"
            onChange={(e) => setTyped(e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-col gap-1">
        <Button
          variant="danger"
          block
          disabled={typed !== 'DELETE' || busy}
          onClick={() => void erase()}
        >
          Erase everything
        </Button>
        <Button variant="ghost" block onClick={onBack}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
