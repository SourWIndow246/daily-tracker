import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from './cn'

export interface SummaryRowProps {
  icon?: LucideIcon
  /** What this row is about, e.g. "Water". */
  label: string
  /** The logged result, e.g. "6 of 8 glasses". */
  value: ReactNode
  /** Trailing control, e.g. an "Edit" button or a +1 IconButton. */
  action?: ReactNode
  /** Makes the label and value one tap target (e.g. to expand the card). */
  onClick?: () => void
  className?: string
}

/** One-line recap used when a card is collapsed or done: icon, label, value, optional action. */
export function SummaryRow({
  icon: Icon,
  label,
  value,
  action,
  onClick,
  className,
}: SummaryRowProps) {
  const body = (
    <>
      {Icon && <Icon aria-hidden="true" className="size-5 shrink-0 text-accent" />}
      {/* Labels are one short word ("Sleep"): keep them whole; the value wraps on very narrow phones. */}
      <span className="shrink-0 text-sm text-ink-muted">{label}</span>
      <span className="tabular min-w-0 flex-1 text-sm leading-snug font-medium text-ink">
        {value}
      </span>
    </>
  )
  return (
    <div className={cn('flex min-h-11 items-center gap-3', className)}>
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="press -mx-2 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left hover:bg-surface-2"
        >
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
      )}
      {action}
    </div>
  )
}
