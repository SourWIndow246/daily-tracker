import { useId, useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { CategoryColor } from '@/core/types'
import { catVar } from '@/ui/colors'

// Recharts is imported only here; this module is always loaded through React.lazy.

export interface Point {
  x: string
  y: number
}

const tick = { fill: 'var(--ink-muted)', fontSize: 12 }
const tooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--r-md)',
  color: 'var(--ink)',
  boxShadow: 'var(--shadow-2)',
}
const HEIGHT = 220
/** Draw-in on first render; off under reduced motion. */
const ANIM = { duration: 600, easing: 'ease-out' } as const
const reduced = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const COMPACT = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })

export interface TrendChartProps {
  kind: 'line' | 'bar'
  data: Point[]
  color: CategoryColor
  /** Name shown in the tooltip, e.g. "Mood". */
  name: string
  domain?: [number, number]
  goal?: number
  goalLabel?: string
  /** Shortens big y-axis numbers (for example 12,000 to 12K) so they are not cut off. */
  compactY?: boolean
}

export function TrendChart({
  kind,
  data: rawData,
  color,
  name,
  domain,
  goal,
  goalLabel,
  compactY,
}: TrendChartProps) {
  const stroke = catVar(color)
  // Callers rebuild the array on every render; keep one identity per content so Recharts does
  // not restart (and visibly truncate) its draw-in animation on unrelated re-renders.
  const signature = JSON.stringify(rawData)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- signature is the content key
  const data = useMemo(() => rawData, [signature])
  const animate = !reduced()
  const gradId = `fill-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const common = { data, margin: { top: 8, right: 8, bottom: 0, left: -16 } }
  const axes = (
    <>
      <CartesianGrid stroke="var(--line)" strokeOpacity={0.55} vertical={false} />
      <XAxis
        dataKey="x"
        tick={tick}
        tickLine={false}
        axisLine={{ stroke: 'var(--line)' }}
        minTickGap={16}
      />
      <YAxis
        tick={tick}
        tickLine={false}
        axisLine={false}
        domain={domain ?? [0, 'auto']}
        allowDecimals={false}
        width={compactY ? 52 : 44}
        tickFormatter={compactY ? (v: number) => COMPACT.format(v) : undefined}
      />
      <Tooltip
        contentStyle={tooltipStyle}
        cursor={
          kind === 'bar'
            ? { fill: 'var(--surface-2)', fillOpacity: 0.6 }
            : { stroke: 'var(--line)' }
        }
      />
      {goal !== undefined && (
        <ReferenceLine
          y={goal}
          stroke="var(--ink-muted)"
          strokeDasharray="4 4"
          label={{
            value: goalLabel ?? 'Goal',
            fill: 'var(--ink-muted)',
            fontSize: 12,
            position: 'insideTopRight',
          }}
        />
      )}
    </>
  )
  return (
    <ResponsiveContainer width="100%" height={HEIGHT}>
      {kind === 'line' ? (
        <AreaChart {...common}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: stroke, stopOpacity: 0.28 }} />
              <stop offset="100%" style={{ stopColor: stroke, stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {axes}
          <Area
            type="monotone"
            dataKey="y"
            name={name}
            stroke={stroke}
            strokeWidth={2.25}
            fill={`url(#${gradId})`}
            baseValue={domain ? domain[0] : 0}
            isAnimationActive={animate}
            animationDuration={ANIM.duration}
            animationEasing={ANIM.easing}
            dot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2, fill: stroke }}
            activeDot={{ r: 5.5, stroke: 'var(--surface)', strokeWidth: 2, fill: stroke }}
          />
        </AreaChart>
      ) : (
        <BarChart {...common}>
          {axes}
          <Bar
            dataKey="y"
            name={name}
            fill={stroke}
            fillOpacity={0.9}
            radius={[6, 6, 2, 2]}
            maxBarSize={28}
            isAnimationActive={animate}
            animationDuration={ANIM.duration}
            animationEasing={ANIM.easing}
          />
        </BarChart>
      )}
    </ResponsiveContainer>
  )
}

export interface ScatterProps {
  points: { x: number; y: number }[]
  color: CategoryColor
  xName: string
  yName: string
}

export function ScatterPlot({ points, color, xName, yName }: ScatterProps) {
  const fill = catVar(color)
  return (
    <ResponsiveContainer width="100%" height={HEIGHT}>
      <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid stroke="var(--line)" strokeOpacity={0.55} />
        <XAxis
          type="number"
          dataKey="x"
          name={xName}
          unit=" h"
          tick={tick}
          tickLine={false}
          domain={['auto', 'auto']}
        />
        <YAxis
          type="number"
          dataKey="y"
          name={yName}
          tick={tick}
          tickLine={false}
          axisLine={false}
          domain={[1, 5]}
          ticks={[1, 2, 3, 4, 5]}
          width={44}
        />
        <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} />
        <Scatter
          data={points}
          fill={fill}
          stroke="var(--surface)"
          strokeWidth={2}
          isAnimationActive={!reduced()}
          animationDuration={ANIM.duration}
          animationEasing={ANIM.easing}
        />
      </ScatterChart>
    </ResponsiveContainer>
  )
}
