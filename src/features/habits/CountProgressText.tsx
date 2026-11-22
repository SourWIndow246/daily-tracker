import { TickNumber } from '@/ui/TickNumber'
import { formatCount } from './habits.count'

/**
 * "12 / 20 pages" with the count ticking. Wraps instead of truncating, and is hidden from
 * assistive tech because the ring beside it already says "12 of 20 pages".
 */
export function CountProgressText({
  count,
  target,
  unit,
  className,
}: {
  count: number
  target: number
  unit?: string | undefined
  className?: string
}) {
  return (
    <span aria-hidden="true" className={className ?? 'tabular text-sm text-ink-muted break-words'}>
      <TickNumber value={count} format={formatCount} />
      {` / ${formatCount(target)}${unit ? ` ${unit}` : ''}`}
    </span>
  )
}
