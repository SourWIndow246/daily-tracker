import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { cn } from '@/ui/cn'

/** A router link styled like a Button (avoids nesting a button inside a link). */
export function LinkButton({
  variant = 'primary',
  className,
  ...rest
}: ComponentProps<typeof Link> & { variant?: 'primary' | 'secondary' }) {
  return (
    <Link
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors',
        variant === 'primary'
          ? 'bg-accent text-accent-ink hover:brightness-110'
          : 'border border-line bg-surface-2 text-ink hover:bg-line',
        className,
      )}
      {...rest}
    />
  )
}
