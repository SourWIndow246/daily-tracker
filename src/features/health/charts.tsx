import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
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
}
const HEIGHT = 220

export interface TrendChartProps {
  kind: 'line' | 'bar'
  data: Point[]
  color: CategoryColor
  /** Name shown in the tooltip, e.g. "Mood". */
  name: string
  domain?: [number, number]
  goal?: number
  goalLabel?: string
}

export function TrendChart({ kind, data, color, name, domain, goal, goalLabel }: TrendChartProps) {
  const stroke = catVar(color)
  const common = { data, margin: { top: 8, right: 8, bottom: 0, left: -16 } }
  const axes = (
    <>
      <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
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
        width={44}
      />
      <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: 'var(--line)' }} />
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
        <LineChart {...common}>
          {axes}
          <Line
            type="monotone"
            dataKey="y"
            name={name}
            stroke={stroke}
            strokeWidth={2}
            dot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2, fill: stroke }}
          />
        </LineChart>
      ) : (
        <BarChart {...common}>
          {axes}
          <Bar dataKey="y" name={name} fill={stroke} radius={[4, 4, 0, 0]} maxBarSize={28} />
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
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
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
        <Scatter data={points} fill={fill} stroke="var(--surface)" strokeWidth={2} />
      </ScatterChart>
    </ResponsiveContainer>
  )
}
