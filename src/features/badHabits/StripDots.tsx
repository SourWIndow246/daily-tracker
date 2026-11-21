import { cn } from '@/ui/cn'
import type { StripDay } from './badHabits.logic'

/**
 * One dot per day, oldest to newest. Clean days are filled and the rest are outlined, so the meaning
 * never rests on colour alone. Read out as a single summary.
 */
export function StripDots({ days }: { days: readonly StripDay[] }) {
  const count = days.filter((d) => d.clean).length
  return (
    <span
      role="img"
      aria-label={`${count} of the last ${days.length} days clean`}
      className="flex w-full items-center gap-0.5"
    >
      {days.map((d) => (
        <span
          key={d.date}
          aria-hidden="true"
          className={cn(
            'aspect-square max-w-3 min-w-0 flex-1 rounded-full border',
            d.clean ? 'border-success bg-success' : 'border-line-strong bg-transparent',
          )}
        />
      ))}
    </span>
  )
}
