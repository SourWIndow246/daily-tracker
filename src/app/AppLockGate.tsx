import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence } from 'motion/react'
import { lockDueOnReturn, lockOnHide } from '@/core/appLockPolicy'
import { isLockSuspended, setLocked } from '@/core/lockState'
import { isNative } from '@/core/platform'
import { useSettingsStatus } from '@/core/settings'
import { LOCK_HINT_KEY } from '@/features/lock/lockHint'

// The lock screen (and the fingerprint and privacy plugins) load only when a lock exists.
const LockScreen = lazy(() =>
  import('@/features/lock/LockScreen').then((m) => ({ default: m.LockScreen })),
)

/**
 * A synchronous hint that a lock is set, so a device without one renders the app on the first
 * frame instead of waiting for IndexedDB. The stored settings stay the source of truth: if they
 * hold a lock the hint missed, the app is unmounted the moment they load.
 */
function readLockHint(): boolean {
  try {
    return localStorage.getItem(LOCK_HINT_KEY) === '1'
  } catch {
    return false
  }
}
function writeLockHint(on: boolean) {
  try {
    if (on) localStorage.setItem(LOCK_HINT_KEY, '1')
    else localStorage.removeItem(LOCK_HINT_KEY)
  } catch {
    // storage blocked: the gate still works, it just waits for settings when a lock is set
  }
}

/** Covers the screen while the lock screen's code loads, so nothing shows through. */
function LockCover() {
  return <div className="fixed inset-0 z-[100] bg-bg" aria-hidden="true" />
}

/**
 * Holds the app back until the PIN is entered, when an app lock is set. While locked the app
 * itself is not rendered at all (only the lock screen, in a portal above everything); with no lock
 * the children render as soon as the stored settings have been read, with nothing else loaded.
 * It re-locks when the app has been in the background for the chosen time.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { settings, ready } = useSettingsStatus()
  const lock = settings.appLock
  const lockAfter = lock?.lockAfterMinutes
  const hasLock = lock !== null
  const [unlocked, setUnlocked] = useState(false)
  const [hinted] = useState(readLockHint)

  // No lock (yet, or any more): nothing to unlock. Turning the lock on from Settings therefore
  // leaves you in the app, since you are already in.
  if (ready && !hasLock && !unlocked) setUnlocked(true)
  const locked = ready && hasLock && !unlocked

  useLayoutEffect(() => {
    setLocked(locked || (!ready && hinted))
    return () => setLocked(false)
  }, [ready, locked, hinted])

  useEffect(() => {
    if (ready) writeLockHint(hasLock)
  }, [ready, hasLock])

  // Re-lock after time in the background: the page being hidden (web) or the app going to the
  // background (Android). "Immediately" locks as it leaves, so nothing shows when it comes back.
  useEffect(() => {
    if (!hasLock || lockAfter === undefined) return
    let hiddenAt: number | null = null
    const away = () => {
      if (isLockSuspended() || hiddenAt !== null) return
      hiddenAt = Date.now()
      if (lockOnHide(lockAfter)) setUnlocked(false)
    }
    const back = () => {
      const at = hiddenAt
      hiddenAt = null
      if (at === null || isLockSuspended()) return
      if (lockDueOnReturn(lockAfter, at, Date.now())) setUnlocked(false)
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? away() : back())
    document.addEventListener('visibilitychange', onVisibility)

    let cancelled = false
    let removeNative: (() => void) | undefined
    if (isNative()) {
      void import('@capacitor/app')
        .then(async ({ App }) => {
          const handle = await App.addListener('appStateChange', (s) =>
            s.isActive ? back() : away(),
          )
          if (cancelled) void handle.remove()
          else removeNative = () => void handle.remove()
        })
        .catch(() => {}) // without the plugin the page visibility events above still work
    }
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      removeNative?.()
    }
  }, [hasLock, lockAfter])

  // Recents preview hidden (and screenshots blocked) on Android while the lock is on.
  const privacyWasOn = useRef(false)
  useEffect(() => {
    if (!ready || (!hasLock && !privacyWasOn.current)) return
    privacyWasOn.current = hasLock
    if (!isNative()) return
    void import('@/core/biometric').then((m) => m.setPrivacyScreen(hasLock))
  }, [ready, hasLock])

  // While the lock screen is up nothing else on the page can be reached by keyboard or screen reader.
  useEffect(() => {
    if (!locked) return
    const root = document.getElementById('root')
    if (root) root.inert = true
    return () => {
      if (root) root.inert = false
    }
  }, [locked])

  // After unlocking, focus lands on the page rather than on a lock screen that has just gone.
  const wasLocked = useRef(false)
  useEffect(() => {
    if (locked) wasLocked.current = true
    else if (wasLocked.current) {
      wasLocked.current = false
      document.getElementById('main')?.focus({ preventScroll: true })
    }
  }, [locked])

  // Settings not read yet: with no lock hinted, show the app straight away (same tree position as
  // below, so it stays mounted); with one hinted, keep everything covered until the PIN.
  if (!ready) return hinted ? createPortal(<LockCover />, document.body) : <>{children}</>
  return (
    <>
      {/* Mounted while unlocked, and during the lock screen's short exit so the app is revealed. */}
      {unlocked || !hasLock ? children : null}
      {createPortal(
        <AnimatePresence>
          {locked && lock && (
            <Suspense key="lock" fallback={<LockCover />}>
              <LockScreen lock={lock} onUnlock={() => setUnlocked(true)} />
            </Suspense>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
