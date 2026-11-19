import { motion } from 'motion/react'
import type { CategoryColor } from '@/core/types'
import { AnimatedCheck } from '@/ui/AnimatedCheck'
import { catBg } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, EASE_OUT } from '@/ui/motionTokens'

/**
 * Large round check circle. Empty ring when open; fills with the habit colour, pops once and
 * draws a tick when done. Decorative: the surrounding button carries the name and state.
 */
export function HabitCheck({ done, color }: { done: boolean; color: CategoryColor }) {
  return (
    <motion.span
      aria-hidden="true"
      initial={false}
      animate={CAN_ANIMATE && done ? { scale: [0.85, 1.08, 1] } : { scale: 1 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color] duration-200 motion-reduce:transition-none',
        done
          ? cn(catBg[color], 'border-transparent text-accent-ink')
          : 'border-ink-muted bg-surface',
      )}
    >
      {done && <AnimatedCheck className="size-5" strokeWidth={3.5} />}
    </motion.span>
  )
}
