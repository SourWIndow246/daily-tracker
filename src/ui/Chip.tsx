import { useEffect, useRef, type ComponentProps } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react'
import type { CategoryColor } from '@/core/types'
import { AnimatedCheck } from './AnimatedCheck'
import { cn } from './cn'
import { ColorDot } from './ColorDot'
import { CAN_ANIMATE, EASE_OUT, spring } from './motionTokens'

export interface ChipProps extends ComponentProps<'button'> {
  /** When defined the chip is a toggle and exposes aria-pressed. */
  selected?: boolean
  color?: CategoryColor
  /** Chips of one exclusive group share this id so the selected fill slides between them. */
  layoutId?: string
  /** Compact chips for dense tag lists. */
  size?: 'md' | 'sm'
}

/**
 * Pill button for tags and filters. Raised when off, pressed in when on. The selected state
 * shows a check as well as a fill, and pops once when toggled.
 */
export function Chip({
  selected,
  color,
  layoutId,
  size = 'md',
  className,
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const mounted = useRef(false)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    if (selected === undefined || reduce || !CAN_ANIMATE || !ref.current || layoutId) return
    void animate(
      ref.current,
      { scale: selected ? [1, 1.06, 1] : [1, 0.97, 1] },
      { duration: 0.28, ease: EASE_OUT },
    )
  }, [selected, reduce, layoutId])

  const slide = Boolean(layoutId) && selected
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={selected}
      className={cn(
        'press relative isolate inline-flex items-center border text-left [overflow-wrap:anywhere]',
        size === 'sm'
          ? "min-h-9 gap-1.5 rounded-md px-2.5 text-[13px] after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']"
          : 'min-h-11 gap-2 rounded-lg px-3 text-sm',
        'transition-[color,background-color,border-color,box-shadow,translate] duration-150',
        selected
          ? cn('border-accent text-ink', !slide && 'bg-accent/12 shadow-inset')
          : 'border-line bg-surface text-ink-muted shadow-1 hover:-translate-y-px hover:bg-surface-2 hover:shadow-2',
        className,
      )}
      {...rest}
    >
      {slide && (
        <motion.span
          layoutId={layoutId}
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-[inherit] bg-accent/12 shadow-inset"
          transition={spring.snappy}
        />
      )}
      {selected ? (
        <AnimatedCheck className="size-4 shrink-0 text-accent" />
      ) : color ? (
        <ColorDot color={color} />
      ) : null}
      {children}
    </button>
  )
}
