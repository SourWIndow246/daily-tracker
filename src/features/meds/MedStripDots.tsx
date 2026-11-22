import { cn } from '@/ui/cn'
import { adherenceTotals, type StripDay } from './meds.logic'

/**
 * One dot per day, oldest to newest. Every dose taken is a filled dot, some taken a half-filled
 * dot, none taken an outlined dot, and days with nothing due a tiny faint dot, so the meaning never
 * rests on colour alone. Read out as one summary.
 */
export function MedStripDots({ days }: { days: readonly StripDay[] }) {
  const { taken, due } = adherenceTotals(days)
  return (
    <span
      role="img"
      aria-label={`${taken} of ${due} doses taken in the last ${days.length} days`}
      className="flex w-full items-center gap-0.5"
    >
      {days.map((d) => (
        <span
          key={d.date}
          aria-hidden="true"
          data-state={d.state}
          className="flex aspect-square max-w-3 min-w-0 flex-1 items-center justify-center"
        >
          <span
            className={cn(
              'block rounded-full border',
              d.state === 'none' && 'size-1 border-line bg-line',
              d.state === 'full' && 'size-full border-success bg-success',
              d.state === 'missed' && 'size-full border-line-strong bg-transparent',
              d.state === 'partial' &&
                'size-full border-success bg-gradient-to-t from-success from-50% to-transparent to-50%',
            )}
          />
        </span>
      ))}
    </span>
  )
}
