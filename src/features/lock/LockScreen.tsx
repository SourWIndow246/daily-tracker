import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { motion } from 'motion/react'
import { Delete, Fingerprint } from 'lucide-react'
import { afterWrongTry, formatWait, remainingWaitMs, triesLeft } from '@/core/appLockPolicy'
import { verifyPin } from '@/core/appLockCrypto'
import { verifyBiometric } from '@/core/biometric'
import { isNative } from '@/core/platform'
import { getSettings, setSettings } from '@/core/settings'
import type { AppLock } from '@/core/types'
import { Button } from '@/ui/Button'
import { cn } from '@/ui/cn'
import { EraseDevice } from './EraseDevice'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
/** Unlock exit: ease-in, well under 200ms, because this plays on every open. */
const EXIT = { duration: 0.18, ease: [0.7, 0, 0.84, 0] } as const
const SHAKE = [0, -8, 8, -8, 8, -8, 8, 0]

const padKey =
  'flex size-18 items-center justify-center rounded-full border border-line bg-surface-2 text-2xl font-semibold tabular-nums text-ink select-none ' +
  'transition-colors duration-100 hover:bg-line disabled:cursor-not-allowed disabled:opacity-40 [@media(max-height:700px)]:size-16'

const FOCUSABLE = 'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])'

export interface LockScreenProps {
  lock: AppLock
  onUnlock: () => void
}

/** Full-screen PIN pad (and fingerprint on Android). Rendered by AppLockGate, above everything. */
export function LockScreen({ lock, onUnlock }: LockScreenProps) {
  const root = useRef<HTMLDivElement>(null)
  const [entered, setEntered] = useState('')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)
  const [shakes, setShakes] = useState(0)
  const [message, setMessage] = useState('')
  const [view, setView] = useState<'pin' | 'forgot'>('pin')
  const [now, setNow] = useState(() => Date.now())
  const flashTimer = useRef<number | undefined>(undefined)

  const waitMs = remainingWaitMs(lock, now)
  const waiting = waitMs > 0
  const showFingerprint = lock.biometric && isNative()

  // Count the pause down once a second, only while there is one.
  useEffect(() => {
    if (remainingWaitMs(lock, Date.now()) <= 0) return
    const id = window.setInterval(() => {
      setNow(Date.now())
      if (remainingWaitMs(lock, Date.now()) <= 0) {
        window.clearInterval(id)
        setMessage('')
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [lock])

  useEffect(() => () => window.clearTimeout(flashTimer.current), [])

  // Focus starts on the dialog itself, and a click or Tab can never leave it.
  useEffect(() => {
    root.current?.focus({ preventScroll: true })
    const onFocusIn = (e: FocusEvent) => {
      if (root.current && e.target instanceof Node && !root.current.contains(e.target)) {
        root.current.focus({ preventScroll: true })
      }
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [])

  async function succeed(current: AppLock) {
    if (current.failed > 0 || current.lockedUntil > 0) {
      await setSettings({ appLock: { ...current, failed: 0, lockedUntil: 0 } })
    }
    onUnlock()
  }

  async function submit(pin: string) {
    setBusy(true)
    try {
      // Read fresh, so tries counted by an earlier attempt are never lost.
      const current = (await getSettings()).appLock ?? lock
      if (remainingWaitMs(current, Date.now()) > 0) {
        setNow(Date.now())
        setEntered('')
        return
      }
      if (await verifyPin(pin, current)) {
        await succeed(current)
        return
      }
      const next = afterWrongTry(current, Date.now())
      await setSettings({ appLock: next })
      const at = Date.now()
      setNow(at)
      setEntered('')
      setFlash(true)
      setShakes((n) => n + 1)
      window.clearTimeout(flashTimer.current)
      flashTimer.current = window.setTimeout(() => setFlash(false), 420)
      const wait = remainingWaitMs(next, at)
      const left = triesLeft(next.failed)
      setMessage(
        wait > 0
          ? 'Too many wrong tries.'
          : `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left before a pause.`,
      )
    } finally {
      setBusy(false)
    }
  }

  function press(digit: string) {
    if (busy || waiting) return
    setFlash(false)
    setMessage('')
    const next = (entered + digit).slice(0, lock.length)
    setEntered(next)
    if (next.length === lock.length) void submit(next)
  }

  function backspace() {
    if (busy || waiting) return
    setEntered((e) => e.slice(0, -1))
  }

  async function fingerprint() {
    if (await verifyBiometric()) await succeed((await getSettings()).appLock ?? lock)
  }

  // Ask for the fingerprint once when the screen opens.
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current || !showFingerprint) return
    asked.current = true
    void fingerprint()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [])

  // Physical keyboard: digits and Backspace, as on the on-screen pad.
  useEffect(() => {
    if (view !== 'pin') return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') backspace()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function trapTab(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab' || !root.current) return
    const items = [...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === root.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <motion.div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Daily is locked"
      tabIndex={-1}
      onKeyDown={trapTab}
      exit={{ opacity: 0, scale: 1.02, pointerEvents: 'none', transition: EXIT }}
      className="fixed inset-0 z-[100] flex flex-col items-center overflow-y-auto bg-bg px-6 pt-safe pb-safe text-ink outline-none"
    >
      <div className="flex w-full max-w-xs flex-1 flex-col items-center justify-center gap-5 py-6">
        <div className="text-center">
          <h1 className="font-display text-4xl font-semibold">Daily</h1>
          <p className="mt-1 text-sm text-ink-muted">Your day, in your pocket.</p>
        </div>

        {view === 'forgot' ? (
          <EraseDevice onBack={() => setView('pin')} />
        ) : (
          <>
            <div className="flex flex-col items-center gap-3">
              <motion.div
                key={shakes}
                animate={{ x: shakes > 0 ? SHAKE : 0 }}
                transition={{ duration: 0.3 }}
                role="img"
                aria-label={`${entered.length} of ${lock.length} digits entered`}
                className="flex h-6 items-center gap-3"
              >
                {Array.from({ length: lock.length }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className={cn(
                      'size-3.5 rounded-full border-2 transition-colors duration-100',
                      flash
                        ? 'border-danger bg-danger'
                        : i < entered.length
                          ? 'border-ink bg-ink'
                          : 'border-ink-muted bg-transparent',
                    )}
                  />
                ))}
              </motion.div>
              <p
                role="status"
                className={cn(
                  'min-h-10 text-center text-sm [overflow-wrap:anywhere]',
                  message ? 'text-danger' : 'text-ink-muted',
                )}
              >
                {waiting ? (
                  <>
                    {message && `${message} `}
                    <span aria-hidden="true">Try again in {formatWait(waitMs)}.</span>
                  </>
                ) : (
                  message || 'Enter your PIN'
                )}
              </p>
            </div>

            <div role="group" aria-label="PIN pad" className="grid grid-cols-3 gap-x-5 gap-y-3">
              {DIGITS.map((d) => (
                <PadKey key={d} label={d} disabled={waiting} onPress={() => press(d)} />
              ))}
              <span aria-hidden="true" />
              <PadKey label="0" disabled={waiting} onPress={() => press('0')} />
              <motion.button
                type="button"
                aria-label="Delete last digit"
                disabled={waiting || entered.length === 0}
                onClick={backspace}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.1 }}
                className={cn(padKey, 'border-transparent bg-transparent hover:bg-surface-2')}
              >
                <Delete aria-hidden="true" className="size-6" />
              </motion.button>
            </div>

            <div className="flex w-full flex-col items-stretch gap-1">
              {showFingerprint && (
                <Button variant="secondary" block onClick={() => void fingerprint()}>
                  <Fingerprint aria-hidden="true" className="size-5" />
                  Unlock with fingerprint
                </Button>
              )}
              <Button variant="ghost" block onClick={() => setView('forgot')}>
                Forgot PIN?
              </Button>
            </div>
          </>
        )}
      </div>
    </motion.div>
  )
}

function PadKey({
  label,
  disabled,
  onPress,
}: {
  label: string
  disabled: boolean
  onPress: () => void
}) {
  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onPress}
      whileTap={{ scale: 0.94 }}
      transition={{ duration: 0.1 }}
      className={padKey}
    >
      {label}
    </motion.button>
  )
}
