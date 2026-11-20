import { Flame } from 'lucide-react'
import { TickNumber } from '@/ui/TickNumber'

/** Flame plus a ticking streak count; renders nothing for a zero streak. */
export function StreakBadge({ streak, unit }: { streak: number; unit: 'day' | 'week' }) {
  if (streak <= 0) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-warning-ink">
      <Flame aria-hidden="true" className="size-4" />
      <span aria-hidden="true" className="tabular">
        <TickNumber value={streak} />
        {unit === 'day' ? 'd' : 'w'}
      </span>
      <span className="sr-only">{`${streak} ${unit} streak`}</span>
    </span>
  )
}
