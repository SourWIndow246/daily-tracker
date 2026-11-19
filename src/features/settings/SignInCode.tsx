import { useState, type FormEvent } from 'react'
import { isNative } from '@/core/platform'
import { verifyCode } from '@/core/sync'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'

/**
 * Finish signing in by typing the code from the email. In the Android app this is the main path:
 * the emailed link opens a browser, not the app. Success flips the session, so the parent re-renders.
 */
export function SignInCode({ email }: { email: string }) {
  const native = isNative()
  const { toast } = useToast()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(undefined)
    setBusy(true)
    try {
      await verifyCode(email, code)
      toast('Signed in.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check that code. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-label="Sign in with a code"
      className="mt-4 flex flex-col gap-3 border-t border-line pt-4"
      noValidate
    >
      <p role="status" className="text-sm text-ink-muted">
        {native
          ? `We sent an email to ${email}. Type the code from it below.`
          : `Link sent to ${email}. Open it on this device to finish signing in.`}
      </p>
      <Field
        label="Or enter the code from the email"
        error={error}
        hint={
          native
            ? 'The code is 6 to 10 digits.'
            : 'The code is 6 to 10 digits. Handy if the link opens on another device.'
        }
      >
        {(p) => (
          <TextInput
            {...p}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" variant={native ? 'primary' : 'secondary'} disabled={busy}>
        {busy ? 'Checking' : 'Sign in with code'}
      </Button>
    </form>
  )
}
