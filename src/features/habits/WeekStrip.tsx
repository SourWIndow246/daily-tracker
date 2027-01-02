import { fromKey } from '@/core/dates'
import type { CategoryColor } from '@/core/types'
import { catBg } from '@/ui/colors'
import { cn } from '@/ui/cn'
import type { RecentDay } from './habits.logic'

const letter = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow' })

/**
 * The last seven days, oldest to newest, filled where the habit was done: small dots on a phone, day
 * letters where there is room. Read out as one summary.
 */
export function WeekStrip({ days, color }: { days: readonly RecentDay[]; color: CategoryColor }) {
  const count = days.filter((d) => d.done).length
  return (
    <span
      role="img"
      aria-label={`${count} of the last ${days.length} days done`}
      className="inline-flex items-center gap-1 lg:gap-1.5"
    >
      {days.map((d) => (
        <span
          key={d.date}
          aria-hidden="true"
          className={cn(
            'size-2 rounded-full text-xs font-medium lg:grid lg:size-8 lg:place-items-center',
            d.done
              ? cn(catBg[color], 'text-accent-ink')
              : d.neutral
                ? 'border border-dashed border-line-strong'
                : 'bg-line lg:bg-surface-2',
          )}
        >
          <span className="max-lg:hidden">{letter.format(fromKey(d.date))}</span>
        </span>
      ))}
    </span>
  )
}
