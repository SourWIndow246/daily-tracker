import { cn } from './cn'

/** Loading placeholder block. Size it with className (e.g. "h-12 w-full"). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-surface-2', className)} />
  )
}
