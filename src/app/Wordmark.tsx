import { cn } from '@/ui/cn'

/** The logo as words: a tall d, the rest of the name smaller beside it, and the dot. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <p className={cn('font-display leading-none font-semibold tracking-tight', className)}>
      <span className="sr-only">Daily</span>
      <span aria-hidden="true">
        d<span className="text-[0.62em]">aily</span>
        <span className="text-[var(--brand-dot)]">.</span>
      </span>
    </p>
  )
}
