import { motion, useReducedMotion } from 'motion/react'
import { CAN_ANIMATE, EASE_OUT } from './motionTokens'

/** Check mark whose stroke draws in on mount. Inherits currentColor. */
export function AnimatedCheck({
  className,
  strokeWidth = 3,
  delay = 0,
}: {
  className?: string
  strokeWidth?: number
  delay?: number
}) {
  const reduce = useReducedMotion()
  const draw = CAN_ANIMATE && !reduce
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        initial={draw ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.26, ease: EASE_OUT, delay }}
      />
    </svg>
  )
}
