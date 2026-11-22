import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { CAN_ANIMATE, EASE_IN, EASE_OUT } from './motionTokens'

/**
 * Height-animated show/hide that grows from its trigger: opens in `open` seconds (ease-out) and
 * closes faster. Reduced motion and tests get a plain conditional render.
 */
export function Expand({
  show,
  id,
  open = 0.22,
  close = 0.12,
  children,
}: {
  show: boolean
  id?: string
  open?: number
  close?: number
  children: ReactNode
}) {
  const reduce = useReducedMotion()
  if (!CAN_ANIMATE || reduce) return show ? <div id={id}>{children}</div> : null
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="expand"
          id={id}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1, transition: { duration: open, ease: EASE_OUT } }}
          exit={{ height: 0, opacity: 0, transition: { duration: close, ease: EASE_IN } }}
          className="-m-1 overflow-hidden p-1"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
