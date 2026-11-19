import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { CAN_ANIMATE, DURATION, EASE_OUT } from '@/ui/motionTokens'

/** Height-animated show/hide. Tests and reduced motion get a plain conditional render. */
export function Collapse({ show, children }: { show: boolean; children: ReactNode }) {
  const reduce = useReducedMotion()
  if (!CAN_ANIMATE || reduce) return show ? <div>{children}</div> : null
  const t = { duration: DURATION.base, ease: EASE_OUT }
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="collapse"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1, transition: t }}
          exit={{ height: 0, opacity: 0, transition: { ...t, duration: DURATION.fast } }}
          // Padding with an equal negative margin keeps focus rings from being clipped.
          className="-m-1 overflow-hidden p-1"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
