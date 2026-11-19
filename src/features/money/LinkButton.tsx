import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { cn } from '@/ui/cn'

/** A router link styled like a 44px secondary Button (avoids nesting a button inside a link). */
export function LinkButton({ className, ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'press inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line bg-surface-2 px-4 text-sm font-medium text-ink shadow-1 transition-colors hover:bg-line',
        className,
      )}
      {...rest}
    />
  )
}
