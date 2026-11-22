import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'motion/react'
import { CAN_ANIMATE } from '@/ui/motionTokens'

/** Grows from the tapped button, eases out; leaves quicker, eases in. */
const OPEN_EASE = [0.16, 1, 0.3, 1] as const
const CLOSE_EASE = [0.7, 0, 0.84, 0] as const

export interface FocusShellProps {
  label: string
  /** Viewport point (the tapped Focus button's centre) the view grows from. */
  origin?: { x: number; y: number }
  /** Escape or a swipe away: leave the view (timer keeps running). */
  onRequestClose: () => void
  children: ReactNode
}

/**
 * Full-screen layer in a portal. The app behind is made inert while it is open, so keyboard and
 * screen reader users stay inside. Mount it inside AnimatePresence for the exit.
 */
export function FocusShell({ label, origin, onRequestClose, children }: FocusShellProps) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      root?.removeAttribute('inert')
      if (prev?.isConnected) prev.focus()
    }
  }, [])

  const animated = CAN_ANIMATE
  const grow = animated && !reduce
  const transformOrigin = origin ? `${origin.x}px ${origin.y}px` : '50% 100%'

  return createPortal(
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-testid="focus-view"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onRequestClose()
      }}
      style={{ transformOrigin }}
      initial={animated ? (grow ? { opacity: 0, scale: 0.15 } : { opacity: 0 }) : false}
      animate={{
        opacity: 1,
        scale: 1,
        transition: { duration: grow ? 0.35 : 0.2, ease: OPEN_EASE },
      }}
      exit={{
        opacity: 0,
        ...(grow ? { scale: 0.15 } : {}),
        transition: { duration: grow ? 0.15 : 0.12, ease: CLOSE_EASE },
      }}
      className="pt-safe pb-safe fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-bg text-ink"
    >
      {children}
    </motion.div>,
    document.body,
  )
}
