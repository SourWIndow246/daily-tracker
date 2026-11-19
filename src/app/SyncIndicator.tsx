import { Cloud, CloudAlert, CloudCheck, CloudOff, RefreshCw, type LucideIcon } from 'lucide-react'
import { useSyncStatus, type SyncState } from '@/core/syncStatus'
import { cn } from '@/ui/cn'

const VIEW: Record<SyncState, { label: string; icon: LucideIcon }> = {
  offline: { label: 'Offline', icon: CloudOff },
  idle: { label: 'Synced', icon: CloudCheck },
  syncing: { label: 'Syncing', icon: RefreshCw },
  error: { label: 'Sync error', icon: CloudAlert },
  'signed-out': { label: 'Local only', icon: Cloud },
}

/** Icon plus text, so state never relies on colour alone. Agent E drives `syncStatus`. */
export function SyncIndicator({ className }: { className?: string }) {
  const { status, error } = useSyncStatus()
  const { label, icon: Icon } = VIEW[status]
  return (
    <span
      className={cn(
        'inline-flex min-h-11 items-center gap-1.5 text-sm',
        status === 'error' ? 'text-danger' : 'text-ink-muted',
        className,
      )}
      title={error ?? undefined}
    >
      <Icon aria-hidden="true" className={cn('size-4', status === 'syncing' && 'animate-spin')} />
      <span>{label}</span>
    </span>
  )
}
