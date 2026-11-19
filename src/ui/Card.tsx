import type { ComponentProps, ReactNode } from 'react'
import { cn } from './cn'

export interface CardProps extends ComponentProps<'section'> {
  /** Adds a touch press-in; use when the whole card is a tap target. */
  interactive?: boolean
}

/** Layered paper: hairline border, soft elevation, a gentle lift on hover. */
export function Card({ className, interactive, ...rest }: CardProps) {
  return (
    <section
      className={cn(
        'card shadow-1 rounded-lg border border-line bg-surface p-4',
        interactive && 'card-press',
        className,
      )}
      {...rest}
    />
  )
}

export interface CardHeaderProps {
  title: string
  subtitle?: string
  /** Optional trailing control, e.g. a Button or IconButton. */
  action?: ReactNode
  /** Heading level to keep the document outline correct. Default 2. */
  level?: 2 | 3
  className?: string
}

export function CardHeader({ title, subtitle, action, level = 2, className }: CardHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <div className={cn('mb-3 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <Heading className="text-lg leading-snug">{title}</Heading>
        {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
