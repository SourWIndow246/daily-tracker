import { AnimatePresence, motion } from 'motion/react'
import type { Key, ReactNode } from 'react'
import { cn } from './cn'
import { CAN_ANIMATE, DURATION, EASE_IN, EASE_OUT, spring } from './motionTokens'

export interface AnimatedListProps<T> {
  items: readonly T[]
  getKey: (item: T) => Key
  renderItem: (item: T) => ReactNode
  /** Rendered as a <ul>; each item is an <li>. */
  className?: string
  itemClassName?: string
  /**
   * Rows open and close their height instead of sliding, so whatever is around the list moves with
   * them. For rows that leave one list for another; the rows do not animate a change of order.
   */
  collapse?: boolean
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
  collapse,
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
  if (collapse) {
    return (
      <ul className={className} aria-label={label}>
        <AnimatePresence initial={false}>
          {items.map((it) => (
            <motion.li
              key={getKey(it)}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
              className={cn('overflow-hidden', itemClassName)}
            >
              {renderItem(it)}
            </motion.li>
          ))}
        </AnimatePresence>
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
