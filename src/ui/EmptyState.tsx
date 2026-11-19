import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from './cn'

export interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  /** One clear next step, usually a Button. */
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-4 py-10 text-center', className)}>
      {Icon && (
        <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-surface-2 text-ink-muted">
          <Icon aria-hidden="true" className="size-6" />
        </span>
      )}
      <h3 className="text-lg">{title}</h3>
      {description && <p className="max-w-prose text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
