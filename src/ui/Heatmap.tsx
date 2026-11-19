import { useMemo, type CSSProperties } from 'react'
import { addDays, rangeKeys, todayKey, weekRange } from '@/core/dates'
import type { CategoryColor, DateKey } from '@/core/types'
import { catVar } from './colors'
import { cn } from './cn'

export interface HeatmapProps {
  /** Intensity per day; missing days count as 0. */
  values: Record<DateKey, number>
  /** Value that maps to the strongest colour. */
  max: number
  color: CategoryColor
  /** Accessible summary of the whole chart. */
  label: string
  /** Number of week columns, ending with the week of `endDate`. Default 12. */
  weeks?: number
  endDate?: DateKey
  weekStartsOn?: 0 | 1
  /** Makes each day a button (e.g. navigate to that day). */
  onSelect?: (date: DateKey) => void
  /** Tooltip / accessible text for one day. Default "date: value". */
  describe?: (date: DateKey, value: number) => string
  className?: string
}

const LEVELS = [0, 25, 50, 75, 100]

function levelPct(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0
  const idx = Math.min(LEVELS.length - 1, Math.ceil((value / max) * (LEVELS.length - 1)))
  return LEVELS[idx] ?? 0
}

/** Calendar heatmap: one column per week, seven rows. Intensity is also in each cell's text alternative. */
export function Heatmap({
  values,
  max,
  color,
  label,
  weeks = 12,
  endDate,
  weekStartsOn = 1,
  onSelect,
  describe = (d, v) => `${d}: ${v}`,
  className,
}: HeatmapProps) {
  const end = endDate ?? todayKey()
  const days = useMemo(() => {
    const lastWeekStart = weekRange(end, weekStartsOn).from
    const start = addDays(lastWeekStart, -(weeks - 1) * 7)
    return rangeKeys(start, addDays(lastWeekStart, 6))
  }, [end, weeks, weekStartsOn])

  return (
    <div
      role="group"
      aria-label={label}
      className={cn('grid grid-flow-col grid-rows-7 gap-0.5', className)}
      style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
    >
      {days.map((d, i) => {
        const future = d > end
        const v = values[d] ?? 0
        const pct = levelPct(v, max)
        // Diagonal wave: delay grows with column + row (CSS only, runs once on mount).
        const wave = `${((i / 7) | 0) * 9 + (i % 7) * 7}ms`
        const style = {
          '--d': wave,
          background:
            pct === 0
              ? 'var(--surface-2)'
              : `color-mix(in srgb, ${catVar(color)} ${Math.max(pct, 30)}%, var(--surface-2))`,
        } as CSSProperties
        const base = 'heat-cell aspect-square min-w-0 rounded-sm'
        if (future)
          return (
            <span
              key={d}
              aria-hidden="true"
              className={base}
              style={
                {
                  '--d': wave,
                  background: 'color-mix(in srgb, var(--surface-2) 45%, transparent)',
                } as CSSProperties
              }
            />
          )
        const text = describe(d, v)
        return onSelect ? (
          <button
            key={d}
            type="button"
            aria-label={text}
            title={text}
            onClick={() => onSelect(d)}
            className={cn(base, 'outline-offset-1')}
            style={style}
          />
        ) : (
          <span key={d} role="img" aria-label={text} title={text} className={base} style={style} />
        )
      })}
    </div>
  )
}
