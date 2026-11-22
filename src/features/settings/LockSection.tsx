import { useEffect, useState, type FormEvent } from 'react'
import { LOCK_AFTER_OPTIONS } from '@/core/appLockPolicy'
import { createAppLock, isValidPin, verifyPin } from '@/core/appLockCrypto'
import { biometricAvailable, verifyBiometric } from '@/core/biometric'
import { isNative } from '@/core/platform'
import { getSettings, setSettings, useSettings } from '@/core/settings'
import type { AppLock, LockAfter } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { Sheet } from '@/ui/Sheet'
import { TextInput } from '@/ui/TextInput'
import { Toggle } from '@/ui/Toggle'
import { useToast } from '@/ui/Toast'
import { Segmented } from './Segmented'

type Mode = 'enable' | 'change' | 'disable'

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 6)

function PinInput({
  value,
  onChange,
  ...p
}: { value: string; onChange: (v: string) => void } & Record<string, unknown>) {
  return (
    <TextInput
      {...p}
      type="password"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(digitsOnly(e.target.value))}
    />
  )
}

const TITLES: Record<Mode, string> = {
  enable: 'Set a PIN',
  change: 'Change PIN',
  disable: 'Turn off app lock',
}

/** Set, change or confirm-to-remove the PIN. The hash is made here; the PIN itself is never kept. */
function PinSheet({
  mode,
  canFingerprint,
  onClose,
}: {
  mode: Mode | null
  canFingerprint: boolean
  onClose: () => void
}) {
  const { toast } = useToast()
  const [current, setCurrent] = useState('')
  const [pin, setPin] = useState('')
  const [again, setAgain] = useState('')
  const [fingerprint, setFingerprint] = useState(true)
  const [errors, setErrors] = useState<{ current?: string; pin?: string; again?: string }>({})
  const [busy, setBusy] = useState(false)

  function close() {
    setCurrent('')
    setPin('')
    setAgain('')
    setErrors({})
    onClose()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!mode || busy) return
    const next: typeof errors = {}
    setBusy(true)
    try {
      const stored = (await getSettings()).appLock
      if (mode !== 'enable') {
        if (!stored || !(await verifyPin(current, stored))) next.current = 'That is not your PIN.'
      }
      if (mode !== 'disable') {
        if (!isValidPin(pin)) next.pin = 'Use 4 to 6 digits.'
        else if (pin !== again) next.again = 'The two PINs do not match.'
      }
      setErrors(next)
      if (Object.keys(next).length > 0) return

      if (mode === 'disable') {
        await setSettings({ appLock: null })
        toast('App lock is off.')
      } else {
        let biometric =
          mode === 'enable' ? canFingerprint && fingerprint : (stored?.biometric ?? false)
        if (
          mode === 'enable' &&
          biometric &&
          !(await verifyBiometric('Confirm your fingerprint'))
        ) {
          biometric = false
          toast('Fingerprint was not set up, so the PIN alone unlocks Daily.')
        }
        const made = await createAppLock(pin, {
          lockAfterMinutes: stored?.lockAfterMinutes ?? 0,
          biometric,
        })
        await setSettings({ appLock: made })
        toast({ tone: 'success', message: mode === 'enable' ? 'App lock is on.' : 'PIN changed.' })
      }
      close()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={mode !== null}
      onOpenChange={(o) => !o && close()}
      title={mode ? TITLES[mode] : ''}
      description={
        mode === 'enable'
          ? 'Use 4 to 6 digits. There is no way to recover a forgotten PIN.'
          : undefined
      }
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {mode !== 'enable' && (
          <Field label="Current PIN" error={errors.current}>
            {(p) => <PinInput {...p} value={current} onChange={setCurrent} />}
          </Field>
        )}
        {mode !== 'disable' && (
          <>
            <Field label={mode === 'change' ? 'New PIN' : 'PIN'} error={errors.pin}>
              {(p) => <PinInput {...p} value={pin} onChange={setPin} />}
            </Field>
            <Field label="Enter it again" error={errors.again}>
              {(p) => <PinInput {...p} value={again} onChange={setAgain} />}
            </Field>
          </>
        )}
        {mode === 'enable' && canFingerprint && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={fingerprint}
              onChange={(e) => setFingerprint(e.target.checked)}
              className="size-5 shrink-0 accent-accent"
            />
            Use fingerprint (the PIN is the fallback)
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant={mode === 'disable' ? 'danger' : 'primary'} loading={busy}>
            {mode === 'enable' ? 'Turn on' : mode === 'change' ? 'Change PIN' : 'Turn off'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

/** Me > App lock: ask for a PIN (or fingerprint on Android) whenever Daily opens. Off by default. */
export function LockSection() {
  const { appLock: lock } = useSettings()
  const [mode, setMode] = useState<Mode | null>(null)
  const [canFingerprint, setCanFingerprint] = useState(false)
  const native = isNative()

  useEffect(() => {
    if (!native) return
    let live = true
    void biometricAvailable().then((ok) => live && setCanFingerprint(ok))
    return () => {
      live = false
    }
  }, [native])

  function patch(changes: Partial<AppLock>) {
    if (lock) void setSettings({ appLock: { ...lock, ...changes } })
  }

  async function toggleFingerprint(on: boolean) {
    if (on && !(await verifyBiometric('Confirm your fingerprint'))) return
    patch({ biometric: on })
  }

  return (
    <>
      <Card>
        <div className="flex flex-col gap-5">
          <Toggle
            label="Lock Daily with a PIN"
            pressed={lock !== null}
            onPressedChange={(on) => setMode(on ? 'enable' : 'disable')}
          />

          {lock && (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Lock after</span>
                <Segmented
                  label="Lock after"
                  value={`${lock.lockAfterMinutes}`}
                  options={LOCK_AFTER_OPTIONS}
                  onChange={(v) => patch({ lockAfterMinutes: Number(v) as LockAfter })}
                />
                <p className="text-sm text-ink-muted">
                  How long Daily can be out of sight before it asks again.
                </p>
              </div>

              {native && canFingerprint && (
                <Toggle
                  label="Use fingerprint"
                  pressed={lock.biometric}
                  onPressedChange={(on) => void toggleFingerprint(on)}
                />
              )}

              <div>
                <Button variant="secondary" onClick={() => setMode('change')}>
                  Change PIN
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-2 text-sm text-ink-muted">
          <p>
            Your journal, cycle and money notes stay on this device. The lock keeps them private if
            someone else picks up your phone.
          </p>
          <p>
            The PIN is saved only as a scrambled hash on this device. It is never synced or put in a
            backup, and it cannot be recovered. If you forget it, the only way back in is to erase
            this device&apos;s data and start again; whatever you already synced returns when you
            sign in.
          </p>
          {native && (
            <p>
              While the lock is on, Daily is hidden in your recent apps and screenshots are blocked.
            </p>
          )}
        </div>
      </Card>

      <PinSheet mode={mode} canFingerprint={canFingerprint} onClose={() => setMode(null)} />
    </>
  )
}
