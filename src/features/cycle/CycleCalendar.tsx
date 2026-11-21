import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { format } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, fromKey, monthRange, rangeKeys, toKey, weekRange } from '@/core/dates'
import type { DateKey, PeriodLog } from '@/core/types'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import type { Projection } from './cycle.logic'
import { FLOW_DOTS, flowPhrase } from './cycle.labels'

interface Props {
  byDate: ReadonlyMap<DateKey, PeriodLog>
  projection: Projection
  today: DateKey
  weekStartsOn: 0 | 1
  onSelect: (date: DateKey) => void
}

const KEY_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

const monthStart = (k: DateKey): DateKey => monthRange(k).from

function describeDay(
  date: DateKey,
  today: DateKey,
  row: PeriodLog | undefined,
  projection: Projection,
): string {
  const parts = [format(fromKey(date), 'EEE d MMM')]
  if (date === today) parts.push('today')
  if (row) {
    parts.push(flowPhrase(row.flow), 'logged')
    if (row.symptoms.length > 0)
      parts.push(`${row.symptoms.length} ${row.symptoms.length === 1 ? 'symptom' : 'symptoms'}`)
  } else if (date > today) parts.push('in the future')
  else parts.push('not logged')
  if (!row && projection.periodDays.has(date)) parts.push('predicted period, an estimate')
  if (projection.fertileDays.has(date)) parts.push('estimated fertile window')
  return parts.join(', ')
}

/**
 * Month calendar as an ARIA grid: one tab stop, arrow keys move between days, Enter or Space opens the
 * day. Meaning is carried by shape as well as colour: dots count flow, a dashed outline is a predicted
 * period, a bar underneath is the fertile window, a ring is today.
 */
export function CycleCalendar({ byDate, projection, today, weekStartsOn, onSelect }: Props) {
  const [month, setMonth] = useState<DateKey>(monthStart(today))
  const [active, setActive] = useState<DateKey>(today)
  const grid = useRef<HTMLDivElement>(null)
  const focusAfter = useRef<DateKey | null>(null)

  const range = useMemo(() => monthRange(month), [month])
  const weeks = useMemo(() => {
    const first = weekRange(range.from, weekStartsOn).from
    const last = weekRange(range.to, weekStartsOn).to
    const days = rangeKeys(first, last)
    const rows: DateKey[][] = []
    for (let i = 0; i < days.length; i += 7) rows.push(days.slice(i, i + 7))
    return rows
  }, [range, weekStartsOn])

  const heads = useMemo(() => {
    // 2 March 2026 is a Monday; Sunday-first weeks start the day before.
    const first = addDays('2026-03-02', weekStartsOn === 0 ? -1 : 0)
    return Array.from({ length: 7 }, (_, i) => {
      const d = fromKey(addDays(first, i))
      return { short: format(d, 'EEEEE'), full: format(d, 'EEEE') }
    })
  }, [weekStartsOn])

  // The roving tab stop must be a day that is on screen.
  const inMonth = (k: DateKey) => k >= range.from && k <= range.to
  const tabStop = inMonth(active) ? active : inMonth(today) ? today : range.from

  useEffect(() => {
    const k = focusAfter.current
    if (!k) return
    focusAfter.current = null
    grid.current?.querySelector<HTMLElement>(`[data-date="${k}"]`)?.focus()
  })

  function moveTo(k: DateKey) {
    setActive(k)
    setMonth(monthStart(k))
    focusAfter.current = k
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = KEY_STEP[e.key]
    if (step === undefined) return
    e.preventDefault()
    moveTo(addDays(tabStop, step))
  }

  const title = format(fromKey(month), 'MMMM yyyy')
  const shift = (n: number) => {
    const d = fromKey(month)
    setMonth(monthStart(toKey(new Date(d.getFullYear(), d.getMonth() + n, 1))))
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <IconButton icon={ChevronLeft} label="Previous month" onClick={() => shift(-1)} />
        <h3 className="text-center font-display text-lg font-medium" aria-live="polite">
          {title}
        </h3>
        <IconButton icon={ChevronRight} label="Next month" onClick={() => shift(1)} />
      </div>
      {/* The day buttons inside hold focus (roving tab stop); the grid only relays arrow keys. */}
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus */}
      <div
        ref={grid}
        role="grid"
        aria-label={`Cycle calendar, ${title}`}
        onKeyDown={onKeyDown}
        className="flex flex-col gap-1"
      >
        <div role="row" className="grid grid-cols-7 gap-1">
          {heads.map((h) => (
            <div
              key={h.full}
              role="columnheader"
              aria-label={h.full}
              className="py-1 text-center text-xs font-medium text-ink-muted"
            >
              {h.short}
            </div>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7 gap-1">
            {week.map((d) => {
              if (!inMonth(d)) return <div key={d} role="gridcell" aria-hidden="true" />
              const row = byDate.get(d)
              const future = d > today
              const predicted = !row && projection.periodDays.has(d)
              const fertile = projection.fertileDays.has(d)
              return (
                <div key={d} role="gridcell">
                  <button
                    type="button"
                    data-date={d}
                    aria-label={describeDay(d, today, row, projection)}
                    aria-disabled={future && !row ? true : undefined}
                    tabIndex={d === tabStop ? 0 : -1}
                    onClick={() => {
                      setActive(d)
                      if (!future || row) onSelect(d)
                    }}
                    className={cn(
                      'press relative flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-md border-2 text-sm tabular transition-colors',
                      // One border colour per state: cn() does not resolve conflicting classes.
                      predicted ? 'border-dashed border-cat-pink' : 'border-transparent',
                      row ? 'bg-cat-rose/25 font-semibold' : 'hover:bg-surface-2',
                      fertile && 'border-b-4 border-b-cat-violet',
                      future && !row && 'text-ink-muted',
                      d === today && 'ring-2 ring-accent ring-offset-1 ring-offset-surface',
                    )}
                  >
                    <span aria-hidden="true">{Number(d.slice(8))}</span>
                    <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                      {row &&
                        Array.from({ length: FLOW_DOTS[row.flow] }, (_, i) => (
                          <span key={i} className="size-1.5 rounded-full bg-cat-rose" />
                        ))}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
