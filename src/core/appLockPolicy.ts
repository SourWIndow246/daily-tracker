import type { AppLock, LockAfter } from './types'

/** Wrong tries allowed before each pause. */
export const TRIES_PER_ROUND = 5
const BASE_WAIT_MS = 30_000
const MAX_WAIT_MS = 15 * 60_000

export const LOCK_AFTER_OPTIONS: readonly { value: `${LockAfter}`; label: string }[] = [
  { value: '0', label: 'Immediately' },
  { value: '1', label: '1 minute' },
  { value: '5', label: '5 minutes' },
]

/**
 * How long PIN entry pauses after the given total of wrong tries: nothing until every fifth try,
 * then 30 seconds, doubling each round (1 min, 2 min, ...) up to 15 minutes.
 */
export function lockoutMs(failed: number): number {
  if (failed <= 0 || failed % TRIES_PER_ROUND !== 0) return 0
  const round = failed / TRIES_PER_ROUND
  return Math.min(BASE_WAIT_MS * 2 ** (round - 1), MAX_WAIT_MS)
}

/** Milliseconds of waiting left. Capped, so winding the clock back cannot buy a longer wait. */
export function remainingWaitMs(lock: Pick<AppLock, 'lockedUntil'>, now: number): number {
  return Math.max(0, Math.min(lock.lockedUntil - now, MAX_WAIT_MS))
}

/** The record after one more wrong PIN: counts the try and starts the wait when a round is used up. */
export function afterWrongTry(lock: AppLock, now: number): AppLock {
  const failed = lock.failed + 1
  const wait = lockoutMs(failed)
  return { ...lock, failed, lockedUntil: wait > 0 ? now + wait : lock.lockedUntil }
}

/** Tries left before the next wait (never 0: at 0 the wait has started). */
export function triesLeft(failed: number): number {
  return TRIES_PER_ROUND - (failed % TRIES_PER_ROUND)
}

/** "0:27" style countdown, rounded up so it never shows 0:00 while still waiting. */
export function formatWait(ms: number): string {
  const total = Math.ceil(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/**
 * Whether coming back to the app needs the PIN. `hiddenAt` is when it left the screen. A clock that
 * moved backwards (negative time away) counts as "long enough".
 */
export function lockDueOnReturn(lockAfter: LockAfter, hiddenAt: number, now: number): boolean {
  if (lockAfter === 0) return true
  const away = now - hiddenAt
  return away < 0 || away >= lockAfter * 60_000
}

/** True when the app should lock the moment it is backgrounded (Immediately). */
export const lockOnHide = (lockAfter: LockAfter): boolean => lockAfter === 0
