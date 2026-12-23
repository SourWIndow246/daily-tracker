import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import {
  pauseSync,
  resumeSync,
  signIn,
  signInWithGoogle,
  signOut,
  syncNow,
  unsyncedCount,
  useSyncSession,
} from '@/core/sync'
import { useSyncStatus } from '@/core/syncStatus'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { isNative } from '@/core/platform'
import { wipeLocalData } from './dataTransfer'
import { SignInCode } from './SignInCode'

const emailSchema = z.email('Enter a valid email address.')

const STATUS_TEXT = {
  offline: 'Offline. Changes are saved here and will sync when you are back online.',
  idle: 'Everything is synced.',
  partial: 'Most of your data is synced.',
  syncing: 'Syncing now.',
  error: 'The last sync did not work. It will retry on its own.',
  'signed-out': '',
} as const

function lastSynced(at: number | null): string {
  if (at === null) return 'Not synced yet in this session.'
  return `Last synced at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
}

/** Google's "G" mark, in Google's own colours (their sign-in branding asks for it unaltered). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

/** Sign in with Google or an emailed link, see sync state, sync now, sign out. */
export function AccountSection() {
  const { configured, user, ready } = useSyncSession()
  const { status, lastSyncedAt, error: syncError } = useSyncStatus()
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [formError, setFormError] = useState<string | undefined>()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [useEmail, setUseEmail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [googling, setGoogling] = useState(false)
  const [googleError, setGoogleError] = useState<string | undefined>()
  const native = isNative()

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    const parsed = emailSchema.safeParse(email.trim())
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message)
      return
    }
    setFormError(undefined)
    setBusy(true)
    try {
      await signIn(parsed.data)
      setSentTo(parsed.data)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send the link. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setGoogleError(undefined)
    setGoogling(true)
    setBusy(true)
    try {
      // Web: the page leaves for Google. Android: a browser tab opens; AuthCallbackEvents finishes it.
      await signInWithGoogle()
    } catch (err) {
      setGoogleError(
        err instanceof Error && err.message
          ? `Could not open Google sign-in: ${err.message}`
          : 'Could not open Google sign-in. Try again.',
      )
    } finally {
      setBusy(false)
      setGoogling(false)
    }
  }

  /** Sign out; with `removeData` also clear this device so the next account starts clean. */
  async function leave(removeData: boolean) {
    setBusy(true)
    // Upload what is waiting first: changes still unsynced when a different account signs in
    // here are removed with the rest of this account's data.
    if (!removeData) await syncNow().catch(() => undefined)
    await pauseSync()
    try {
      const waiting = removeData ? 0 : await unsyncedCount()
      await signOut()
      if (removeData) await wipeLocalData()
      setConfirmRemove(false)
      toast(
        removeData
          ? 'Signed out. Data removed from this device.'
          : waiting > 0
            ? {
                message: `Signed out. ${waiting} ${waiting === 1 ? 'change has' : 'changes have'} not synced yet. Sign in with the same account to upload ${waiting === 1 ? 'it' : 'them'}.`,
                tone: 'error',
              }
            : 'Signed out. Your data stays on this device.',
      )
    } catch {
      toast({ message: 'Could not sign out. Try again.', tone: 'error' })
    } finally {
      resumeSync()
      setBusy(false)
    }
  }

  if (!configured) {
    return (
      <Card>
        <CardHeader title="Account and sync" />
        <p className="text-ink-muted">
          Sync is not set up, so your data stays on this device. To use it on your phone and laptop,
          add a free Supabase project. The steps are in <code>supabase/README.md</code>.
        </p>
      </Card>
    )
  }

  if (!ready) {
    return (
      <Card aria-busy="true">
        <CardHeader title="Account and sync" subtitle="Checking your account…" />
        <div className="h-11" aria-hidden="true" />
      </Card>
    )
  }

  if (!user) {
    return (
      <Card>
        <CardHeader
          title="Sign in and sync"
          subtitle="Sign in to keep your phone and laptop in step. You can keep using the app without it."
          action={
            !useEmail && (
              <Button
                variant="ghost"
                className="min-h-11 shrink-0 px-2 text-sm"
                onClick={() => setUseEmail(true)}
              >
                Sign in using email
              </Button>
            )
          }
        />
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void google()}
          className="self-start"
        >
          <GoogleMark />
          {busy && googling ? 'Opening Google' : 'Continue with Google'}
        </Button>
        {googleError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {googleError}
          </p>
        )}
        {useEmail && (
          <>
            <p className="my-4 text-sm text-ink-muted">Or sign in with your email:</p>
            <form onSubmit={(e) => void sendLink(e)} className="flex flex-col gap-3" noValidate>
              <Field
                label="Email"
                error={formError}
                hint={
                  native
                    ? 'We email you a code. No password.'
                    : 'We email you a one-time link, or a code you can type. No password.'
                }
              >
                {(p) => (
                  <TextInput
                    {...p}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                )}
              </Field>
              <Button type="submit" disabled={busy} className="self-start">
                {busy ? 'Sending' : native ? 'Email me a sign-in code' : 'Email me a sign-in link'}
              </Button>
            </form>
            {sentTo && <SignInCode email={sentTo} />}
          </>
        )}
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader
        title="Account and sync"
        subtitle={`Signed in as ${user.email ?? 'your account'}`}
      />
      <p role="status" className="text-sm text-ink-muted">
        {STATUS_TEXT[status]} {lastSynced(lastSyncedAt)}
      </p>
      {syncError && status === 'error' && <p className="mt-1 text-sm text-danger">{syncError}</p>}
      {syncError && status === 'partial' && (
        <p className="mt-1 text-sm text-ink-muted">{syncError}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" disabled={status === 'syncing'} onClick={() => void syncNow()}>
          Sync now
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => void leave(false)}>
          Sign out
        </Button>
        {!confirmRemove && (
          <Button variant="ghost" disabled={busy} onClick={() => setConfirmRemove(true)}>
            Sign out and remove data from this device
          </Button>
        )}
      </div>
      {confirmRemove && (
        <div
          role="alertdialog"
          aria-label="Remove data from this device"
          className="mt-4 flex flex-col gap-3"
        >
          <p className="text-sm text-ink-muted">
            This clears everything stored on this device. Changes not synced yet will be lost. Your
            cloud copy and your other devices are not touched.
          </p>
          <div className="flex gap-2">
            <Button variant="danger" disabled={busy} onClick={() => void leave(true)}>
              Yes, remove it
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
