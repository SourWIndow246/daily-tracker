import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CAN_ANIMATE, DURATION, EASE_OUT } from './motionTokens'

/** Integer that slides vertically when it changes (up when it grows, down when it shrinks). */
export function TickNumber({ value, className }: { value: number; className?: string }) {
  const reduce = useReducedMotion()
  const [prev, setPrev] = useState(value)
  const [dir, setDir] = useState(1)
  if (value !== prev) {
    setDir(value > prev ? 1 : -1)
    setPrev(value)
  }
  if (!CAN_ANIMATE || reduce) return <span className={className}>{value}</span>
  return (
    <span className={`relative inline-flex overflow-hidden align-bottom ${className ?? ''}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="inline-block"
          initial={{ y: `${dir * 70}%`, opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: `${dir * -70}%`, opacity: 0 }}
          transition={{ duration: DURATION.base, ease: EASE_OUT }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
