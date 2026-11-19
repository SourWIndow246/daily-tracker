import type { ComponentProps } from 'react'
import { Check } from 'lucide-react'
import type { CategoryColor } from '@/core/types'
import { cn } from './cn'
import { ColorDot } from './ColorDot'

export interface ChipProps extends ComponentProps<'button'> {
  /** When defined the chip is a toggle and exposes aria-pressed. */
  selected?: boolean
  color?: CategoryColor
}

/** Pill button for tags and filters. Selected state shows a check as well as a fill. */
export function Chip({
  selected,
  color,
  className,
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm transition-colors',
        selected
          ? 'border-accent bg-accent/10 text-ink'
          : 'border-line bg-surface text-ink-muted hover:bg-surface-2',
        className,
      )}
      {...rest}
    >
      {selected ? (
        <Check aria-hidden="true" className="size-4 text-accent" />
      ) : color ? (
        <ColorDot color={color} />
      ) : null}
      {children}
    </button>
  )
}
