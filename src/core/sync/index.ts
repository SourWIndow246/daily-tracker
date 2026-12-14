/**
 * Public face of the sync layer.
 *
 *   startSync()        call once at app start (returns a cleanup function)
 *   useSyncSession()   { configured, user } for the settings page
 *   signIn / verifyCode / signOut / syncNow / deleteCloudData   actions for that page
 *   pauseSync / resumeSync   hold sync still around destructive actions
 *
 * Sync status itself lives in `core/syncStatus` (read it with `useSyncStatus`).
 */
import { useSyncExternalStore } from 'react'
import { CODE_FORMAT_MESSAGE, codeErrorMessage, normalizeCode } from './authCode'
import { createSyncController, type SyncController } from './controller'
import type { SyncAdapter, SyncUser } from './types'
import { tableOf } from '../db'
import { TABLE_NAMES } from '../types'

export type { SyncAdapter, SyncUser } from './types'
export { dedupeDailyRows } from './engine'

export interface SyncSession {
  /** False when no backend is configured: the app is local-only. */
  configured: boolean
  user: SyncUser | null
  /**
   * False while a configured backend is still loading or reading the stored session, so the
   * settings page can show a neutral state instead of flashing "sign in".
   */
  ready: boolean
}

/** Decided at build time, so local-only builds drop the Supabase client entirely. */
const BACKEND_BUILT = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
)

interface Running {
  adapter: SyncAdapter
  controller: SyncController
  stop: () => void
}

let running: Running | null = null
// A backend-enabled build is "configured but not ready" from the first paint, until startSync loads it.
let session: SyncSession = { configured: BACKEND_BUILT, user: null, ready: !BACKEND_BUILT }
const listeners = new Set<() => void>()

function setSession(next: SyncSession): void {
  session = next
  for (const fn of [...listeners]) fn()
}

/**
 * Start syncing. With no argument it uses Supabase when `VITE_SUPABASE_URL` and
 * `VITE_SUPABASE_ANON_KEY` were set at build time (the client is loaded lazily, off the startup
 * path), and stays local-only otherwise. Pass an adapter (or `null`) to skip that.
 */
export function startSync(adapter?: SyncAdapter | null): () => void {
  if (adapter !== undefined) return begin(adapter)
  if (!BACKEND_BUILT) return begin(null)

  running?.stop()
  running = null
  setSession({ configured: true, user: null, ready: false })
  let cancelled = false
  let stopInner: (() => void) | null = null
  void import('./supabaseAdapter')
    .then((m) => {
      if (!cancelled) stopInner = begin(m.createSupabaseAdapter())
    })
    .catch(() => {
      // The chunk failed to load (offline on a first visit): stay local-only.
      if (!cancelled) stopInner = begin(null)
    })
  return () => {
    cancelled = true
    stopInner?.()
  }
}

function begin(adapter: SyncAdapter | null): () => void {
  running?.stop()
  running = null

  if (!adapter) {
    const controller = createSyncController({ adapter: null })
    setSession({ configured: false, user: null, ready: true })
    return () => controller.stop()
  }

  const controller = createSyncController({ adapter })
  // An auth event is newer than the initial session read, so it must win if it arrives first.
  let sawAuthEvent = false
  const unsubscribe = adapter.onAuthChange((user) => {
    sawAuthEvent = true
    setSession({ configured: true, user, ready: true })
  })
  setSession({ configured: true, user: null, ready: false })
  void adapter
    .getUser()
    .then((user) => {
      if (running?.adapter !== adapter) return
      setSession(
        sawAuthEvent ? { ...session, ready: true } : { configured: true, user, ready: true },
      )
    })
    .catch(() => {
      // a broken session read just leaves the user signed out
      if (running?.adapter === adapter) setSession({ ...session, ready: true })
    })

  const handle: Running = {
    adapter,
    controller,
    stop() {
      unsubscribe()
      controller.stop()
    },
  }
  running = handle
  return () => {
    // A stale cleanup (StrictMode's first mount) must not stop a newer run.
    if (running === handle) {
      handle.stop()
      running = null
    }
  }
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useSyncSession(): SyncSession {
  return useSyncExternalStore(
    subscribe,
    () => session,
    () => session,
  )
}

function need(): Running {
  if (!running) throw new Error('Sync is not set up in this build.')
  return running
}

/** Email a one-time sign-in link. */
export const signIn = (email: string): Promise<void> =>
  Promise.resolve().then(() => need().adapter.signIn(email))
/** Finish signing in with the emailed code. Throws a friendly message when it is wrong or expired. */
export async function verifyCode(email: string, rawCode: string): Promise<void> {
  const code = normalizeCode(rawCode)
  if (!code) throw new Error(CODE_FORMAT_MESSAGE)
  const { adapter } = need()
  try {
    await adapter.verifyCode(email, code)
  } catch (err) {
    throw new Error(codeErrorMessage(err), { cause: err })
  }
}
/** Where Google sends the Android app back to. Must be listed in Supabase's Redirect URLs. */
export const AUTH_CALLBACK = 'dailytracker://auth-callback'
/** True for the URL the Android app is reopened with after Google sign-in. */
export const isAuthCallback = (url: unknown): url is string =>
  typeof url === 'string' && url.toLowerCase().startsWith(AUTH_CALLBACK)

/**
 * "Continue with Google". On the web the page goes to Google and comes back signed in. In the Android
 * app Google opens in a browser tab; `finishOAuth` completes it when the app is reopened with
 * AUTH_CALLBACK (see AuthCallbackEvents).
 */
export async function signInWithGoogle(): Promise<void> {
  const { adapter } = need()
  const { isNative } = await import('../platform')
  if (!isNative()) {
    await adapter.startGoogleSignIn(window.location.origin, false)
    return
  }
  const url = await adapter.startGoogleSignIn(AUTH_CALLBACK, true)
  if (!url) throw new Error('Could not start Google sign-in.')
  const { Browser } = await import('@capacitor/browser')
  await Browser.open({ url })
}

/** Complete a Google sign-in from the callback URL. */
export const finishOAuth = (callbackUrl: string): Promise<void> =>
  Promise.resolve().then(() => need().adapter.finishOAuth(callbackUrl))

export const signOut = (): Promise<void> => Promise.resolve().then(() => need().adapter.signOut())
/** Run a sync pass now. Resolves quietly when sync is not configured. */
export const syncNow = (): Promise<void> =>
  running ? running.controller.syncNow() : Promise.resolve()
/** How many local changes have not reached the server yet. */
export async function unsyncedCount(): Promise<number> {
  let n = 0
  for (const table of TABLE_NAMES) n += await tableOf(table).where('dirty').equals(1).count()
  return n
}
/** Remove every row the signed-in user has on the server. Local data is untouched. */
export const deleteCloudData = (): Promise<void> =>
  Promise.resolve().then(() => need().adapter.deleteAll())
/**
 * Stop syncing and wait until any pass in flight has finished. Pair every call with `resumeSync()`
 * (in a `finally`). Safe when sync is not configured.
 */
export const pauseSync = (): Promise<void> =>
  running ? running.controller.pause() : Promise.resolve()
export const resumeSync = (): void => running?.controller.resume()
