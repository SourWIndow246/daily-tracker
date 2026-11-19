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
import { createSupabaseAdapter } from './supabaseAdapter'
import type { SyncAdapter, SyncUser } from './types'

export type { SyncAdapter, SyncUser } from './types'
export { dedupeDailyRows } from './engine'

export interface SyncSession {
  /** False when no backend is configured: the app is local-only. */
  configured: boolean
  user: SyncUser | null
}

interface Running {
  adapter: SyncAdapter
  controller: SyncController
  stop: () => void
}

let running: Running | null = null
let session: SyncSession = { configured: false, user: null }
const listeners = new Set<() => void>()

function setSession(next: SyncSession): void {
  session = next
  for (const fn of [...listeners]) fn()
}

/**
 * Start syncing. With no argument it uses Supabase when `VITE_SUPABASE_URL` and
 * `VITE_SUPABASE_ANON_KEY` are set, and stays local-only otherwise.
 */
export function startSync(adapter: SyncAdapter | null = createSupabaseAdapter()): () => void {
  running?.stop()
  running = null

  if (!adapter) {
    const controller = createSyncController({ adapter: null })
    setSession({ configured: false, user: null })
    return () => controller.stop()
  }

  const controller = createSyncController({ adapter })
  // An auth event is newer than the initial session read, so it must win if it arrives first.
  let sawAuthEvent = false
  const unsubscribe = adapter.onAuthChange((user) => {
    sawAuthEvent = true
    setSession({ configured: true, user })
  })
  setSession({ configured: true, user: null })
  void adapter
    .getUser()
    .then((user) => {
      if (!sawAuthEvent && running?.adapter === adapter) setSession({ configured: true, user })
    })
    .catch(() => {}) // a broken session read just leaves the user signed out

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
export const signOut = (): Promise<void> => Promise.resolve().then(() => need().adapter.signOut())
/** Run a sync pass now. Resolves quietly when sync is not configured. */
export const syncNow = (): Promise<void> =>
  running ? running.controller.syncNow() : Promise.resolve()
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
