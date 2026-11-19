import type { ComponentProps } from 'react'
import { motion, useReducedMotion, type Variants } from 'motion/react'
import { DURATION, EASE_OUT, RISE } from './motionTokens'

const tags = { div: motion.div, ul: motion.ul, ol: motion.ol, section: motion.section } as const
const itemTags = { div: motion.div, li: motion.li, section: motion.section } as const

const item: Variants = {
  hidden: { opacity: 0, y: RISE },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
}

type StaggerProps = Omit<ComponentProps<typeof motion.div>, 'variants' | 'initial' | 'animate'> & {
  as?: keyof typeof tags
  /** Seconds between children (0.04 to 0.06 feels calm). */
  gap?: number
}

/** Children marked <StaggerItem> rise in one after another when this mounts (not on re-renders). */
export function Stagger({ as = 'div', gap = 0.05, ...rest }: StaggerProps) {
  const reduce = useReducedMotion()
  const Tag = tags[as] as typeof motion.div
  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: reduce ? 0 : gap, delayChildren: reduce ? 0 : 0.03 } },
  }
  return <Tag variants={container} initial="hidden" animate="show" {...rest} />
}

type ItemProps = Omit<ComponentProps<typeof motion.div>, 'variants'> & {
  as?: keyof typeof itemTags
}

export function StaggerItem({ as = 'div', ...rest }: ItemProps) {
  const Tag = itemTags[as] as typeof motion.div
  return <Tag variants={item} {...rest} />
}
