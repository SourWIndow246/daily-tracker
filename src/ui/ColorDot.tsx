import type { CategoryColor } from '@/core/types'
import { catBg } from './colors'
import { cn } from './cn'

/** Decorative colour swatch; never the only carrier of meaning. */
export function ColorDot({
  color,
  size = 'sm',
  className,
}: {
  color: CategoryColor
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block shrink-0 rounded-full',
        size === 'sm' ? 'size-2.5' : 'size-4',
        catBg[color],
        className,
      )}
    />
  )
}
