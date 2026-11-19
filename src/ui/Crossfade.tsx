import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { CAN_ANIMATE, DURATION, EASE_OUT } from './motionTokens'

export interface CrossfadeProps {
  loading: boolean
  /** Shown while loading. Give it the final content's height to avoid a layout jump. */
  skeleton: ReactNode
  children: ReactNode
  className?: string
}

/** Skeleton to content swap: the placeholder fades out, then the content fades in. */
export function Crossfade({ loading, skeleton, children, className }: CrossfadeProps) {
  const reduce = useReducedMotion()
  if (!CAN_ANIMATE) return <div className={className}>{loading ? skeleton : children}</div>
  const t = { duration: reduce ? 0 : DURATION.base, ease: EASE_OUT }
  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={loading ? 'skeleton' : 'content'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: t }}
          exit={{ opacity: 0, transition: { ...t, duration: reduce ? 0 : DURATION.fast } }}
        >
          {loading ? skeleton : children}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
