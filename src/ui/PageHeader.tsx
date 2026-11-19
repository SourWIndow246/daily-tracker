import type { ReactNode } from 'react'
import { cn } from './cn'

export interface PageHeaderProps {
  title: string
  subtitle?: string
  /** Trailing control(s), e.g. a Button. */
  action?: ReactNode
  className?: string
}

/** The page's single h1. */
export function PageHeader({ title, subtitle, action, className }: PageHeaderProps) {
  return (
    <header className={cn('mb-4 flex items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className="text-3xl leading-tight">{title}</h1>
        {subtitle && <p className="text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}
