import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { format } from 'date-fns'
import { fromKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { catVar } from '@/ui/colors'
import { daysBetween } from './weight.logic'

// Recharts is imported only here; this module is always loaded through React.lazy.

export interface WeightChartPoint {
  date: DateKey
  /** The day's value, in the display unit. */
  value: number
  /** 7-day moving average, in the display unit. */
  avg: number
}

export interface WeightChartProps {
  points: WeightChartPoint[]
  unit: string
  /** Goal weight in the display unit. */
  goal?: number | undefined
}

const tick = { fill: 'var(--ink-muted)', fontSize: 12 }
const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--r-md)',
  color: 'var(--ink)',
  boxShadow: 'var(--shadow-2)',
}
const HEIGHT = 240
const SHOW_DOTS_UP_TO = 90
const ANIMATE_UP_TO = 400

const reduced = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const EPOCH = '1970-01-01'
const dayNumber = (d: DateKey): number => daysBetween(EPOCH, d)
const labelOf = (n: number): string => {
  const d = new Date(Date.UTC(1970, 0, 1 + n))
  return format(
    fromKey(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    ),
    'd MMM yyyy',
  )
}
const shortLabel = (n: number): string => labelOf(n).replace(/ \d{4}$/, '')

export default function WeightChart({ points, unit, goal }: WeightChartProps) {
  const stroke = catVar('teal')
  const data = points.map((p) => ({
    t: dayNumber(p.date),
    value: p.value,
    avg: Math.round(p.avg * 10) / 10,
  }))
  const lows = data.map((d) => Math.min(d.value, d.avg))
  const highs = data.map((d) => Math.max(d.value, d.avg))
  if (goal !== undefined) {
    lows.push(goal)
    highs.push(goal)
  }
  const lo = Math.floor(Math.min(...lows) - 1)
  const hi = Math.ceil(Math.max(...highs) + 1)
  const animate = !reduced() && data.length <= ANIMATE_UP_TO
  const dots = data.length <= SHOW_DOTS_UP_TO

  return (
    <ResponsiveContainer width="100%" height={HEIGHT}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
        <CartesianGrid stroke="var(--line)" strokeOpacity={0.55} vertical={false} />
        <XAxis
          dataKey="t"
          type="number"
          scale="linear"
          domain={['dataMin', 'dataMax']}
          tick={tick}
          tickLine={false}
          axisLine={{ stroke: 'var(--line)' }}
          tickFormatter={shortLabel}
          minTickGap={24}
        />
        <YAxis
          tick={tick}
          tickLine={false}
          axisLine={false}
          domain={[lo, hi]}
          allowDecimals={false}
          width={44}
        />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ stroke: 'var(--line)' }}
          labelFormatter={(n) => labelOf(Number(n))}
          formatter={(v, name) => [`${Number(v).toFixed(1)} ${unit}`, name]}
        />
        {goal !== undefined && (
          <ReferenceLine
            y={goal}
            stroke="var(--ink-muted)"
            strokeDasharray="4 4"
            label={{
              value: `Goal ${goal.toFixed(1)} ${unit}`,
              fill: 'var(--ink-muted)',
              fontSize: 12,
              position: 'insideTopRight',
            }}
          />
        )}
        <Line
          type="linear"
          dataKey="value"
          name="Weight"
          stroke={stroke}
          strokeOpacity={0.45}
          strokeWidth={1.5}
          dot={dots ? { r: 3, stroke: 'var(--surface)', strokeWidth: 1.5, fill: stroke } : false}
          activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2, fill: stroke }}
          isAnimationActive={animate}
          animationDuration={600}
          animationEasing="ease-out"
        />
        <Line
          type="monotone"
          dataKey="avg"
          name="7-day average"
          stroke={stroke}
          strokeWidth={2.75}
          dot={false}
          activeDot={false}
          isAnimationActive={animate}
          animationDuration={600}
          animationEasing="ease-out"
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
