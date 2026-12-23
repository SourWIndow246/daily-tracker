import { useState } from 'react'
import { Cloud, CloudAlert, CloudCheck, CloudOff, RefreshCw, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router'
import { syncNow, useSyncSession } from '@/core/sync'
import { useSyncStatus, type SyncState } from '@/core/syncStatus'
import { Button } from '@/ui/Button'
import { cn } from '@/ui/cn'
import { Sheet } from '@/ui/Sheet'

const VIEW: Record<SyncState, { label: string; icon: LucideIcon }> = {
  offline: { label: 'Offline', icon: CloudOff },
  idle: { label: 'Synced', icon: CloudCheck },
  partial: { label: 'Partly synced', icon: CloudAlert },
  syncing: { label: 'Syncing', icon: RefreshCw },
  error: { label: 'Sync error', icon: CloudAlert },
  'signed-out': { label: 'On this device', icon: Cloud },
}

function explain(status: SyncState, configured: boolean, signedIn: boolean): string {
  if (!signedIn) {
    return configured
      ? 'Your data is saved on this device. Sign in to keep your phone and laptop in step. You can keep using the app without it.'
      : 'Your data is saved on this device only. Syncing across devices is not set up in this version.'
  }
  switch (status) {
    case 'offline':
      return 'You are offline. Changes are saved here and will sync when you are back online.'
    case 'syncing':
      return 'Syncing your changes now.'
    case 'error':
      return 'The last sync did not work. It will retry on its own, or you can try now.'
    case 'partial':
      return 'Most of your data is synced across your devices.'
    default:
      return 'Everything is synced across your devices.'
  }
}

function lastSynced(at: number | null): string | null {
  if (at === null) return null
  return `Last synced at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
}

/** Icon plus text pill. Tap it for a plain-words explanation and the next step. */
export function SyncIndicator({ className }: { className?: string }) {
  const { status, error, lastSyncedAt } = useSyncStatus()
  const { configured, user } = useSyncSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { label, icon: Icon } = VIEW[status]
  const signedIn = user !== null
  const synced = signedIn ? lastSynced(lastSyncedAt) : null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Sync status: ${label}. Tap for details`}
        className={cn(
          '-mx-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm transition-[color,background-color,scale] duration-150 hover:bg-surface-2 active:scale-[0.98]',
          status === 'error' ? 'text-danger' : 'text-ink-muted',
          className,
        )}
      >
        <Icon aria-hidden="true" className={cn('size-4', status === 'syncing' && 'animate-spin')} />
        <span>{label}</span>
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Sync">
        <div className="flex flex-col gap-3">
          <p>{explain(status, configured, signedIn)}</p>
          {synced && <p className="text-sm text-ink-muted">{synced}</p>}
          {error && status === 'error' && <p className="text-sm text-danger">{error}</p>}
          {error && status === 'partial' && <p className="text-sm text-ink-muted">{error}</p>}
          <div className="flex flex-wrap gap-2">
            {signedIn && (
              <Button
                variant="secondary"
                disabled={status === 'syncing'}
                onClick={() => void syncNow()}
              >
                Sync now
              </Button>
            )}
            {!signedIn && configured && (
              <Button
                onClick={() => {
                  setOpen(false)
                  void navigate('/settings/sync')
                }}
              >
                Sign in
              </Button>
            )}
          </div>
        </div>
      </Sheet>
    </>
  )
}
