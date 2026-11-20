import { AnimatePresence, motion } from 'motion/react'
import type { Key, ReactNode } from 'react'
import { cn } from './cn'
import { CAN_ANIMATE, EASE_IN, spring } from './motionTokens'

export interface AnimatedListProps<T> {
  items: readonly T[]
  getKey: (item: T) => Key
  renderItem: (item: T) => ReactNode
  /** Rendered as a <ul>; each item is an <li>. */
  className?: string
  itemClassName?: string
  /** Accessible name for the list, if it needs one. */
  label?: string
}

/** List whose rows animate in, out and into new positions (add, remove, complete, reorder). */
export function AnimatedList<T>({
  items,
  getKey,
  renderItem,
  className,
  itemClassName,
  label,
}: AnimatedListProps<T>) {
  if (!CAN_ANIMATE) {
    return (
      <ul className={className} aria-label={label}>
        {items.map((it) => (
          <li key={getKey(it)} className={itemClassName}>
            {renderItem(it)}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className={className} aria-label={label}>
      <AnimatePresence initial={false}>
        {items.map((it) => (
          <motion.li
            key={getKey(it)}
            layout
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            // Leaving: ease-in and quicker than the entrance (it is done with; get out of the way).
            exit={{ opacity: 0, x: -16, transition: { duration: 0.14, ease: EASE_IN } }}
            transition={spring.snappy}
            className={cn(itemClassName)}
          >
            {renderItem(it)}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}
