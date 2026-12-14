import { lazy, Suspense, type ReactNode } from 'react'
import { Skeleton } from '@/ui/Skeleton'
import type { ScatterProps, TrendChartProps } from './charts'

const LazyTrend = lazy(() => import('./charts').then((m) => ({ default: m.TrendChart })))
const LazyScatter = lazy(() => import('./charts').then((m) => ({ default: m.ScatterPlot })))

interface FigureProps {
  /** One-sentence text summary shown under the chart. */
  summary: string
  /** Caption for the visually hidden data table. */
  tableLabel: string
  columns: [string, string]
  rows: [string | number, string | number][]
  children: ReactNode
}

/** Chart + text summary + visually hidden data table, so the data never depends on the picture. */
export function ChartFigure({ summary, tableLabel, columns, rows, children }: FigureProps) {
  return (
    <figure className="m-0">
      <div aria-hidden="true">
        <Suspense fallback={<Skeleton className="h-[220px] w-full" />}>
          <div className="chart-in">{children}</div>
        </Suspense>
      </div>
      <figcaption className="mt-2 text-sm text-ink-muted">{summary}</figcaption>
      <table className="sr-only">
        <caption>{tableLabel}</caption>
        <thead>
          <tr>
            <th scope="col">{columns[0]}</th>
            <th scope="col">{columns[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b], i) => (
            <tr key={i}>
              <td>{a}</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

export function TrendChartLazy(props: TrendChartProps) {
  return <LazyTrend {...props} />
}

export function ScatterLazy(props: ScatterProps) {
  return <LazyScatter {...props} />
}
