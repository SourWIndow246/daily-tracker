import { useLayoutEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router'
import { addDays, fromKey, weekRange } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { Heatmap } from '@/ui/Heatmap'
import { firstLogDate, heatmapSpan } from './heatmapRange'
import type { DayParts } from './insights.logic'

/** Cells never grow past this, so a short history stays a tidy block instead of giant squares. */
const CELL_PX = 14
/** Matches the grid's gap-0.5. */
const GAP_PX = 2
const columnsWidth = (weeks: number): number => weeks * CELL_PX + (weeks - 1) * GAP_PX

const pct = (n: number): string => `${Math.round(n * 100)}%`

function dayLabel(date: DateKey): string {
  return fromKey(date).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function describeDay(date: DateKey, parts: DayParts | undefined): string {
  const label = dayLabel(date)
  if (!parts) return `${label}: nothing logged`
  const values = Object.values(parts)
  const score = values.reduce((a, b) => a + b, 0) / values.length
  const bits = [
    parts.habits !== undefined && `habits ${pct(parts.habits)}`,
    parts.mood !== undefined && `mood ${pct(parts.mood)}`,
    parts.sleep !== undefined && `sleep ${pct(parts.sleep)} of goal`,
    parts.water !== undefined && `water ${pct(parts.water)} of goal`,
  ].filter(Boolean)
  return `${label}: day score ${pct(score)} (${bits.join(', ')})`
}

const monthName = (d: DateKey): string => fromKey(d).toLocaleDateString('en-IN', { month: 'short' })

/** Month label per week column: shown where the month changes, skipping a first label that would be crowded. */
function monthLabels(start: DateKey, weeks: number): (string | null)[] {
  const months = Array.from({ length: weeks }, (_, i) => fromKey(addDays(start, i * 7)).getMonth())
  return months.map((m, i) => {
    if (i === 0) return months[1] !== undefined && months[1] !== m ? null : monthName(start)
    return m !== months[i - 1] ? monthName(addDays(start, i * 7)) : null
  })
}

interface Props {
  parts: Record<DateKey, DayParts>
  scores: Record<DateKey, number>
  /** Days every habit was paused: drawn quietly, not as empty. */
  paused?: ReadonlySet<DateKey>
  today: DateKey
  weekStartsOn: 0 | 1
}

/** Daily scores from the week of the first log (at most a year). Each day opens that day on the Today page. */
export function YearHeatmap({ parts, scores, paused, today, weekStartsOn }: Props) {
  const navigate = useNavigate()
  const loggedDays = Object.keys(scores).length
  const describe = useMemo(
    () => (d: DateKey) =>
      paused?.has(d) && !parts[d] ? `${dayLabel(d)}: habits paused` : describeDay(d, parts[d]),
    [parts, paused],
  )
  const span = useMemo(
    () => heatmapSpan(firstLogDate(scores), today, weekStartsOn),
    [scores, today, weekStartsOn],
  )
  const labels = useMemo(() => (span ? monthLabels(span.start, span.weeks) : []), [span])
  const scroller = useRef<HTMLDivElement>(null)
  const weeks = span?.weeks ?? 0
  // Keep the newest week in view when the grid is wider than the screen.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [weeks])

  return (
    <Card>
      <CardHeader
        title="Your year"
        subtitle="Each square is a day. A stronger colour means a fuller day. Select one to open it."
      />
      {span ? (
        <figure className="m-0">
          <div ref={scroller} className="overflow-x-auto pb-1">
            <div style={{ width: columnsWidth(span.weeks) }}>
              <div
                aria-hidden="true"
                className="mb-1 grid h-4 gap-0.5 text-xs leading-4 text-ink-muted"
                style={{ gridTemplateColumns: `repeat(${span.weeks}, minmax(0, 1fr))` }}
              >
                {labels.map((l, i) => (
                  <span key={i} className="overflow-visible whitespace-nowrap">
                    {l}
                  </span>
                ))}
              </div>
              <Heatmap
                values={scores}
                max={1}
                color="teal"
                label={`Daily score since ${dayLabel(weekRange(span.start, weekStartsOn).from)}`}
                weeks={span.weeks}
                endDate={today}
                weekStartsOn={weekStartsOn}
                quiet={paused}
                describe={(d) => describe(d)}
                onSelect={(d) => navigate(d === today ? '/' : `/?date=${d}`)}
              />
            </div>
          </div>
          <figcaption className="mt-2 text-sm text-ink-muted">
            {`${loggedDays} ${loggedDays === 1 ? 'day' : 'days'} with something logged.`}
          </figcaption>
        </figure>
      ) : (
        <p className="m-0 text-sm text-ink-muted">Your year fills in as you log.</p>
      )}
    </Card>
  )
}
