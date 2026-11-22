import type { CategoryColor } from '@/core/types'
import { catBg } from '@/ui/colors'
import { cn } from '@/ui/cn'
import type { RecentDay } from './habits.logic'

/** Seven small dots, oldest to newest, filled where the habit was done. Read out as one summary. */
export function WeekStrip({ days, color }: { days: readonly RecentDay[]; color: CategoryColor }) {
  const count = days.filter((d) => d.done).length
  return (
    <span
      role="img"
      aria-label={`${count} of the last ${days.length} days done`}
      className="inline-flex items-center gap-1"
    >
      {days.map((d) => (
        <span
          key={d.date}
          aria-hidden="true"
          className={cn(
            'size-2 rounded-full',
            d.done
              ? catBg[color]
              : d.neutral
                ? 'border border-dashed border-line-strong'
                : 'bg-line',
          )}
        />
      ))}
    </span>
  )
}
