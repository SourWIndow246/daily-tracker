import { Clock } from 'lucide-react'
import { HabitCheck } from '@/features/habits/HabitCheck'
import { cn } from '@/ui/cn'
import { formatTime, type Dose } from './meds.logic'

interface Props {
  dose: Dose
  /** Past days read "Missed" instead of "Overdue". */
  past?: boolean
  disabled?: boolean
  onToggle: () => void
}

/** One dose as a tappable row: "Vitamin D · 1000 IU · 9:00" with a check. Names wrap. */
export function DoseRow({ dose, past, disabled, onToggle }: Props) {
  const { med, time, taken, overdue } = dose
  const when = formatTime(time)
  const title = med.dose ? `${med.name} · ${med.dose}` : med.name
  return (
    <button
      type="button"
      aria-pressed={taken}
      aria-label={`Taken: ${title} at ${when}`}
      disabled={disabled}
      onClick={onToggle}
      className="press flex min-h-12 w-full items-center gap-3 rounded-md px-1 py-1 text-left disabled:opacity-50"
    >
      <HabitCheck done={taken} color="emerald" />
      <span className="min-w-0 flex-1">
        <span className={cn('block font-medium break-words', taken && 'text-ink-muted')}>
          {title}
        </span>
        <span className="tabular flex items-center gap-1.5 text-sm text-ink-muted">
          {when}
          {overdue && (
            <span className="inline-flex items-center gap-1 text-warning-ink">
              <Clock aria-hidden="true" className="size-3.5" />
              {past ? 'Missed' : 'Overdue'}
            </span>
          )}
        </span>
      </span>
    </button>
  )
}
