/**
 * Tiny shared flags between the lock gate and code outside it (the Android back button, the
 * fingerprint prompt). Plain module state: no React, nothing to load when the lock is off.
 */
let locked = false
let suspended = 0

/** True while the lock screen is up (or the app has not been unlocked yet). */
export const isLocked = (): boolean => locked
export function setLocked(value: boolean): void {
  locked = value
}

/** True while a system prompt (fingerprint) is open: the app going to the background is not "leaving". */
export const isLockSuspended = (): boolean => suspended > 0

/** Run `fn` with background tracking paused, so the OS prompt does not re-lock the app on return. */
export async function withLockSuspended<T>(fn: () => Promise<T>): Promise<T> {
  suspended++
  try {
    return await fn()
  } finally {
    // The "resumed" event can land just after the prompt promise settles; keep ignoring it briefly.
    setTimeout(() => {
      suspended = Math.max(0, suspended - 1)
    }, 600)
  }
}
