import { syncBus } from '../syncBus'
import { setSyncStatus } from '../syncStatus'
import { syncOnce } from './engine'
import type { SyncAdapter } from './types'

export interface ControllerOptions {
  /** `null` means sync is not configured: the app stays local-only and this controller does nothing. */
  adapter: SyncAdapter | null
  /** Quiet period after a local write before pushing. */
  debounceMs?: number
  /** Poll interval while the tab is visible. */
  intervalMs?: number
  backoffBaseMs?: number
  backoffMaxMs?: number
}

export interface SyncController {
  /** Run a pass now (the "Sync now" button). Joins a pass already in flight; ignores backoff. */
  syncNow(): Promise<void>
  /**
   * Block new passes and wait for the one in flight to finish. Used around destructive actions
   * (delete everything) so a pass cannot re-upload or re-download data mid-way. Calls nest.
   */
  pause(): Promise<void>
  /** Undo one `pause()`; when none remain, sync catches up. */
  resume(): void
  /** Remove every listener and timer. */
  stop(): void
}

const browserOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false
const tabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'

/** `habitLogs` as "habit logs". */
const inWords = (table: string) => table.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`)

function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message
  if (typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string') {
    return e.message
  }
  return 'Sync failed'
}

/**
 * True when the request never reached the server (no signal, captive Wi-Fi, a flaky mobile link).
 * Android often keeps `navigator.onLine` true on a weak 4G connection, so fetch failing is the only sign.
 */
export function isNetworkError(e: unknown): boolean {
  return /failed to fetch|fetch failed|network ?(request failed|error)|load failed|err_internet|err_network/i.test(
    messageOf(e),
  )
}

/** Network failures read as "Offline" until this many in a row; after that the server may really be down. */
export const QUIET_NETWORK_FAILURES = 3

/**
 * Decides WHEN to run `syncOnce`: at start, when the connection returns, when the tab becomes
 * visible, every minute while visible, and shortly after local writes. One pass at a time; failures
 * retry with exponential backoff. Drives `syncStatus` for the indicator.
 */
export function createSyncController(opts: ControllerOptions): SyncController {
  const { adapter } = opts
  const debounceMs = opts.debounceMs ?? 2000
  const intervalMs = opts.intervalMs ?? 60_000
  const backoffBase = opts.backoffBaseMs ?? 2000
  const backoffMax = opts.backoffMaxMs ?? 5 * 60_000

  if (!adapter) {
    setSyncStatus({ status: 'signed-out', error: null })
    return {
      syncNow: () => Promise.resolve(),
      pause: () => Promise.resolve(),
      resume: () => {},
      stop: () => {},
    }
  }
  // Narrowed copy for the closures below.
  const transport: SyncAdapter = adapter

  let stopped = false
  let pauses = 0
  let inFlight: Promise<void> | null = null
  let again = false
  let failures = 0
  /** Network failures in a row; a few stay quiet as "offline" before they read as an error. */
  let networkFailures = 0
  let retryAt = 0
  let debounceTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  async function pass(): Promise<void> {
    if (!browserOnline()) {
      setSyncStatus({ status: 'offline' })
      return
    }
    try {
      // Cheap local read; avoids flashing "Syncing" on every poll while signed out.
      if (!(await transport.getUser())) {
        setSyncStatus({ status: 'signed-out', error: null })
        return
      }
      setSyncStatus({ status: 'syncing', error: null })
      const res = await syncOnce(transport)
      failures = 0
      networkFailures = 0
      retryAt = 0
      if (!res.signedIn) setSyncStatus({ status: 'signed-out', error: null })
      else if (res.missing.length > 0)
        setSyncStatus({
          status: 'partial',
          lastSyncedAt: Date.now(),
          error: `Synced, except ${res.missing.map(inWords).join(', ')}: the sync server needs its latest update first. Those entries stay safe on this device.`,
        })
      else setSyncStatus({ status: 'idle', lastSyncedAt: Date.now(), error: null })
    } catch (e) {
      failures++
      const delay = Math.min(backoffMax, backoffBase * 2 ** (failures - 1))
      retryAt = Date.now() + delay
      clearTimeout(retryTimer)
      // This timer is the end of the wait, even when it fires a moment early by the clock.
      if (!stopped)
        retryTimer = setTimeout(() => {
          retryAt = 0
          void run(false)
        }, delay)
      networkFailures = isNetworkError(e) ? networkFailures + 1 : 0
      const quietNetworkFailure = networkFailures > 0 && networkFailures < QUIET_NETWORK_FAILURES
      setSyncStatus(
        browserOnline() && !quietNetworkFailure
          ? {
              status: 'error',
              error: isNetworkError(e)
                ? 'Could not reach the sync server. Your changes are saved on this device.'
                : messageOf(e),
            }
          : { status: 'offline', error: null },
      )
    }
  }

  function run(manual: boolean): Promise<void> {
    if (stopped || pauses > 0) return Promise.resolve()
    if (inFlight) {
      again = true // something changed mid-pass: go once more when it ends
      return inFlight
    }
    if (!manual && Date.now() < retryAt) return Promise.resolve() // backing off; the retry timer will come
    inFlight = (async () => {
      try {
        do {
          again = false
          await pass()
        } while (again && failures === 0 && !stopped && pauses === 0)
      } finally {
        inFlight = null
      }
    })()
    return inFlight
  }

  const trigger = () => void run(false)

  const onWrite = () => {
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(trigger, debounceMs)
  }
  const onOnline = () => {
    retryAt = 0
    failures = 0
    trigger()
  }
  const onOffline = () => setSyncStatus({ status: 'offline' })
  const onVisible = () => {
    if (!tabHidden()) trigger()
  }

  const unsubBus = syncBus.subscribe(onWrite)
  const unsubAuth = transport.onAuthChange((user) => {
    if (user) {
      retryAt = 0
      failures = 0
      trigger()
    } else {
      setSyncStatus({ status: 'signed-out', error: null })
    }
  })
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisible)
  const interval = setInterval(() => {
    if (!tabHidden()) trigger()
  }, intervalMs)

  trigger()

  return {
    syncNow: () => run(true),
    async pause() {
      pauses++
      clearTimeout(debounceTimer)
      clearTimeout(retryTimer)
      await inFlight
    },
    resume() {
      if (pauses > 0 && --pauses === 0) trigger()
    },
    stop() {
      stopped = true
      unsubBus()
      unsubAuth()
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(interval)
      clearTimeout(debounceTimer)
      clearTimeout(retryTimer)
    },
  }
}
