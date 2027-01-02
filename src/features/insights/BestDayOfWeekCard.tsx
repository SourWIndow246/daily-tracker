import { useMemo } from 'react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, todayKey } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { bestWeekday, scoreMap } from './insights.logic'
import { useInsightsData } from './useInsightsData'

const WINDOW_DAYS = 90
/** Fewer logged days than this and a weekday average says nothing. */
export const MIN_LOGGED_DAYS = 7
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Which weekday your days score best on, over the last 90 days. */
export function BestDayOfWeekCard() {
  const settings = useSettings()
  const today = todayKey()
  const from = addDays(today, -(WINDOW_DAYS - 1))
  const data = useInsightsData(from, today)
  const best = useMemo(() => {
    if (!data) return undefined
    const scores = scoreMap({ from, to: today }, data, settings)
    return Object.keys(scores).length < MIN_LOGGED_DAYS ? null : bestWeekday(scores)
  }, [data, from, today, settings])
  const rows = useMemo(() => {
    if (!best) return []
    const order = [0, 1, 2, 3, 4, 5, 6].map((i) => (i + settings.weekStartsOn) % 7)
    return order.map((wd) => {
      const avg = best.averages[wd]
      return {
        weekday: wd,
        short: NAMES[wd]?.slice(0, 3) ?? '',
        score: avg === null ? null : Math.round((avg ?? 0) * 100),
      }
    })
  }, [best, settings.weekStartsOn])

  const summary = best
    ? `${NAMES[best.weekday]} is your strongest day, with an average score of ${Math.round(best.average * 100)}%.`
    : ''

  return (
    <Card className="h-full">
      <CardHeader
        level={3}
        title="Best day of the week"
        subtitle="Average day score, last 90 days"
      />
      {best === undefined ? (
        <Skeleton className="h-32 w-full" />
      ) : best === null ? (
        <EmptyState
          title="Needs a week of data"
          description="Log at least 7 days and your strongest weekday will show here."
        />
      ) : (
        <figure className="m-0">
          <div className="h-32 w-full" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                accessibilityLayer={false}
                data={rows}
                margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
              >
                <XAxis
                  dataKey="short"
                  tickLine={false}
                  axisLine={{ stroke: 'var(--line)' }}
                  tick={{ fill: 'var(--ink-muted)', fontSize: 12 }}
                />
                <YAxis hide domain={[0, 100]} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)' }}
                  formatter={(v) => [`${String(v)}%`, 'Average score']}
                  contentStyle={{
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--r-sm)',
                    color: 'var(--ink)',
                  }}
                />
                <Bar
                  dataKey="score"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={!reducedMotion()}
                  animationDuration={250}
                >
                  {rows.map((r) => (
                    <Cell
                      key={r.weekday}
                      fill="var(--accent)"
                      fillOpacity={r.weekday === best.weekday ? 1 : 0.4}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="mt-2 text-sm">{summary}</figcaption>
          <table className="sr-only">
            <caption>Average day score by weekday</caption>
            <thead>
              <tr>
                <th scope="col">Weekday</th>
                <th scope="col">Average score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.weekday}>
                  <th scope="row">{NAMES[r.weekday]}</th>
                  <td>{r.score === null ? 'No data' : `${r.score}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </figure>
      )}
    </Card>
  )
}
