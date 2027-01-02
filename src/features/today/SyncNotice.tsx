import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CloudOff, X } from 'lucide-react'
import { useSyncSession } from '@/core/sync'
import { IconButton } from '@/ui/IconButton'

const KEY = 'daily.syncNoticeHidden'

function wasHidden(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

function keepHidden(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
}

/** One line on Today while signed out: what is logged here does not reach the phone, or the other way round. */
export function SyncNotice() {
  const { configured, user, ready } = useSyncSession()
  const [hidden, setHidden] = useState(wasHidden)
  const signedIn = user !== null

  // Signed out again later, perhaps without meaning to, is worth saying once more.
  if (signedIn && hidden) setHidden(false)
  useEffect(() => {
    if (signedIn) keepHidden(false)
  }, [signedIn])

  if (!configured || !ready || signedIn || hidden) return null
  return (
    <div className="mb-3 flex min-h-12 items-center gap-x-3 rounded-lg border border-line bg-surface-2 py-1 pr-1 pl-3 text-sm">
      <CloudOff aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
      <span className="min-w-0 flex-1">Not syncing with your phone</span>
      <Link
        to="/settings/sync"
        className="inline-flex min-h-11 items-center rounded-md px-2 font-medium text-accent hover:bg-surface"
      >
        Sign in
      </Link>
      <IconButton
        icon={X}
        label="Hide this notice"
        onClick={() => {
          keepHidden(true)
          setHidden(true)
        }}
      />
    </div>
  )
}
