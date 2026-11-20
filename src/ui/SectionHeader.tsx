import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from './cn'

export interface SectionHeaderProps {
  title: string
  /** Optional line under the title. */
  subtitle?: ReactNode
  /** Makes the whole header a link (with a chevron), e.g. a Today card opening its page. */
  to?: string
  /** Extra controls on the right (ignored when `to` is set). */
  action?: ReactNode
  level?: 2 | 3
  className?: string
}

/** Card/section heading. With `to`, the header is one large tap target that opens the full page. */
export function SectionHeader({
  title,
  subtitle,
  to,
  action,
  level = 2,
  className,
}: SectionHeaderProps) {
  const H = level === 2 ? 'h2' : 'h3'
  const text = (
    <span className="min-w-0">
      <H className="font-display text-lg font-medium leading-tight text-ink">{title}</H>
      {subtitle && <span className="mt-0.5 block text-sm text-ink-muted">{subtitle}</span>}
    </span>
  )
  if (to) {
    return (
      <Link
        to={to}
        className={cn(
          '-mx-2 -my-1 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-1 transition-colors hover:bg-surface-2',
          className,
        )}
      >
        {text}
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
      </Link>
    )
  }
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-3', className)}>
      {text}
      {action}
    </div>
  )
}
