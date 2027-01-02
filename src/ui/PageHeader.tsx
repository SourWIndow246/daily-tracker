import type { ReactNode } from 'react'
import { cn } from './cn'

export interface PageHeaderProps {
  title: string
  subtitle?: string
  /** Trailing control(s), e.g. a Button. */
  action?: ReactNode
  className?: string
}

/** The page's single h1. On a narrow screen the action wraps below the title instead of
 *  squeezing the subtitle into a sliver. */
export function PageHeader({ title, subtitle, action, className }: PageHeaderProps) {
  return (
    <header
      className={cn('mb-5 flex lg:mt-6 flex-wrap items-end justify-between gap-3', className)}
    >
      <div className="min-w-[min(100%,14rem)] flex-1">
        <h1 className="text-3xl leading-tight lg:text-[2.75rem]">{title}</h1>
        {subtitle && <p className="text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}
