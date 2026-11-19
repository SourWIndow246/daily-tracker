import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { fromKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { Heatmap } from '@/ui/Heatmap'
import type { DayParts } from './insights.logic'

const WEEKS = 53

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

interface Props {
  parts: Record<DateKey, DayParts>
  scores: Record<DateKey, number>
  today: DateKey
  weekStartsOn: 0 | 1
}

/** A year of daily scores. Each day opens that day on the Today page. */
export function YearHeatmap({ parts, scores, today, weekStartsOn }: Props) {
  const navigate = useNavigate()
  const loggedDays = Object.keys(scores).length
  const describe = useMemo(() => (d: DateKey) => describeDay(d, parts[d]), [parts])
  return (
    <Card>
      <CardHeader
        title="Your year"
        subtitle="Each square is a day. Darker means a fuller day. Select one to open it."
      />
      <figure className="m-0">
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[44rem]">
            <Heatmap
              values={scores}
              max={1}
              color="teal"
              label="Daily score for the past year"
              weeks={WEEKS}
              endDate={today}
              weekStartsOn={weekStartsOn}
              describe={(d) => describe(d)}
              onSelect={(d) => navigate(d === today ? '/' : `/?date=${d}`)}
            />
          </div>
        </div>
        <figcaption className="mt-2 text-sm text-ink-muted">
          {loggedDays === 0
            ? 'Nothing logged yet. Your days will fill in here.'
            : `${loggedDays} ${loggedDays === 1 ? 'day' : 'days'} with something logged.`}
        </figcaption>
      </figure>
    </Card>
  )
}
