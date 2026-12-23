import { useSyncExternalStore } from 'react'

/** `partial`: synced, except for what the server has no table for yet (`error` says what). */
export type SyncState = 'offline' | 'idle' | 'partial' | 'syncing' | 'error' | 'signed-out'

export interface SyncStatus {
  status: SyncState
  lastSyncedAt: number | null
  error: string | null
}

let state: SyncStatus = { status: 'signed-out', lastSyncedAt: null, error: null }
const listeners = new Set<() => void>()

export function getSyncStatus(): SyncStatus {
  return state
}

/** Merge a patch into the status. Driven by the sync engine (Agent E). */
export function setSyncStatus(patch: Partial<SyncStatus>): void {
  state = { ...state, ...patch }
  for (const fn of [...listeners]) fn()
}

/** Listen for status changes; returns an unsubscribe function. */
export function subscribeSyncStatus(fn: (s: SyncStatus) => void): () => void {
  return subscribe(() => fn(state))
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribe, getSyncStatus, getSyncStatus)
}
