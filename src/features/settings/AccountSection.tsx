import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { pauseSync, resumeSync, signIn, signOut, syncNow, useSyncSession } from '@/core/sync'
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
  syncing: 'Syncing now.',
  error: 'The last sync did not work. It will retry on its own.',
  'signed-out': '',
} as const

function lastSynced(at: number | null): string {
  if (at === null) return 'Not synced yet in this session.'
  return `Last synced at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
}

/** Sign in with an emailed link, see sync state, sync now, sign out. */
export function AccountSection() {
  const { configured, user, ready } = useSyncSession()
  const { status, lastSyncedAt, error: syncError } = useSyncStatus()
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [formError, setFormError] = useState<string | undefined>()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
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

  /** Sign out; with `removeData` also clear this device so the next account starts clean. */
  async function leave(removeData: boolean) {
    setBusy(true)
    await pauseSync()
    try {
      await signOut()
      if (removeData) await wipeLocalData()
      setConfirmRemove(false)
      toast(
        removeData
          ? 'Signed out. Data removed from this device.'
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
        />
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
