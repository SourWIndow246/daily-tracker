import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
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
  /** Days drawn quietly (hatched) when empty: rest and paused days, neither done nor missed. */
  quiet?: ReadonlySet<DateKey>
  /** Makes each day a button (e.g. navigate to that day). */
  onSelect?: (date: DateKey) => void
  /** Tooltip / accessible text for one day. Default "date: value". */
  describe?: (date: DateKey, value: number) => string
  className?: string
}

const LEVELS = [0, 25, 50, 75, 100]

/** Grid is column-major (one column per week): up/down moves a day, left/right a week. */
const KEY_STEP: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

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
  quiet,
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

  // Roving focus: the whole grid is one tab stop; arrows move between real (non-future) days.
  const selectable = useMemo(() => days.filter((d) => d <= end), [days, end])
  const [active, setActive] = useState<DateKey | null>(null)
  const current = active && selectable.includes(active) ? active : (selectable.at(-1) ?? null)
  // The wave plays on first mount only; later range switches swap cells in without replaying it.
  const [intro, setIntro] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 700)
    return () => clearTimeout(t)
  }, [])
  const cells = useRef(new Map<DateKey, HTMLButtonElement>())

  function moveTo(next: DateKey | undefined) {
    if (!next || next > end) return
    setActive(next)
    cells.current.get(next)?.focus()
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, d: DateKey) {
    const step = KEY_STEP[e.key]
    if (step !== undefined) moveTo(days[days.indexOf(d) + step])
    else if (e.key === 'Home') moveTo(selectable[0])
    else if (e.key === 'End') moveTo(selectable.at(-1))
    else return
    e.preventDefault()
  }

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
        const wave = `${Math.min(((i / 7) | 0) * 9 + (i % 7) * 7, 180)}ms`
        const style = {
          '--d': wave,
          background:
            pct === 0 && quiet?.has(d)
              ? 'repeating-linear-gradient(135deg, var(--line) 0 1px, var(--surface-2) 1px 4px)'
              : pct === 0
                ? 'var(--surface-2)'
                : `color-mix(in srgb, ${catVar(color)} ${Math.max(pct, 30)}%, var(--surface-2))`,
        } as CSSProperties
        const base = cn(intro && 'heat-in', 'aspect-square min-w-0 rounded-sm')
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
            tabIndex={d === current ? 0 : -1}
            ref={(el) => {
              if (el) cells.current.set(d, el)
              else cells.current.delete(d)
            }}
            onKeyDown={(e) => onKeyDown(e, d)}
            onFocus={() => setActive(d)}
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
