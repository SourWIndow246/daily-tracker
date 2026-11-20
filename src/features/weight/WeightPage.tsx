import { lazy, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Plus, Scale, Upload } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { todayKey } from '@/core/dates'
import { update, useRows } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { WeightLog } from '@/core/types'
import { ChartFigure } from '@/features/health/ChartFigure'
import { useDeleteWithUndo } from '@/features/health/useDeleteWithUndo'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { Chip } from '@/ui/Chip'
import { EmptyState } from '@/ui/EmptyState'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { useToast } from '@/ui/Toast'
import { ImportWeightSheet } from './ImportWeightSheet'
import { WeightForm } from './WeightForm'
import { WeightList } from './WeightList'
import { WeightQuickAdd } from './WeightQuickAdd'
import { displayValue, formatDelta, formatNumber, formatWeight } from './units'
import {
  WEIGHT_RANGES,
  changeOver,
  dailyWeights,
  inRange,
  movingAverage,
  newestFirst,
  type RangeId,
} from './weight.logic'

const WeightChart = lazy(() => import('./WeightChart'))

/** Rows in the screen-reader copy of the chart; the full history stays in the list below. */
const TABLE_ROWS = 120

export default function WeightPage() {
  const { date } = useSelectedDate()
  const { weightUnit, goalWeightKg } = useSettings()
  const rows = useRows('weightLogs')
  const [range, setRange] = useState<RangeId>('90d')
  const [logging, setLogging] = useState(false)
  const [importing, setImporting] = useState(false)
  const [editing, setEditing] = useState<WeightLog | null>(null)
  const del = useDeleteWithUndo('weightLogs')
  const { toast } = useToast()

  const daily = useMemo(() => dailyWeights(rows ?? []), [rows])
  const list = useMemo(() => newestFirst(rows ?? []), [rows])
  const today = todayKey()
  const windowed = useMemo(() => inRange(daily, range, today), [daily, range, today])
  // The average is computed over the whole history so the first points of a window are not skewed.
  const averaged = useMemo(() => {
    const avg = new Map(movingAverage(daily).map((p) => [p.date, p.avg]))
    return windowed.map((d) => ({
      date: d.date,
      value: displayValue(d.kg, weightUnit),
      avg: displayValue(avg.get(d.date) ?? d.kg, weightUnit),
    }))
  }, [daily, windowed, weightUnit])

  const latest = daily[daily.length - 1]
  const change = changeOver(daily, today)
  const goalDisplay = goalWeightKg === null ? undefined : displayValue(goalWeightKg, weightUnit)
  const toGoal = latest && goalWeightKg !== null ? latest.kg - goalWeightKg : null

  const actions = (
    <div className="flex shrink-0 gap-2">
      <Button variant="secondary" onClick={() => setImporting(true)}>
        <Upload aria-hidden="true" className="size-4" />
        Import
      </Button>
      <Button onClick={() => setLogging(true)}>
        <Plus aria-hidden="true" className="size-4" />
        Log weight
      </Button>
    </div>
  )

  return (
    <>
      <PageHeader title="Weight" subtitle="Your weigh-ins over time" action={actions} />

      {rows === undefined ? (
        <Skeleton className="h-64 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="No weight logged yet"
          description="Log today's weight, or import your history from another app to see your trend straight away."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setLogging(true)}>Log weight</Button>
              <Button variant="secondary" onClick={() => setImporting(true)}>
                Import weight
              </Button>
            </div>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {latest && <Stat label="Latest" value={formatWeight(latest.kg, weightUnit)} />}
              <Stat
                label="Change vs 7 days ago"
                value={change ? formatDelta(change.deltaKg, weightUnit) : 'Not enough data'}
              />
              {toGoal !== null && (
                <Stat
                  label="To goal"
                  value={formatDelta(toGoal, weightUnit)}
                  hint={`Goal ${formatNumber(goalWeightKg ?? 0, weightUnit)} ${weightUnit}`}
                />
              )}
            </div>
            {goalWeightKg === null && (
              <p className="mt-3 text-sm text-ink-muted">
                Want a goal line on the chart?{' '}
                <Link to="/settings" className="text-accent underline underline-offset-2">
                  Set a goal weight in Me
                </Link>
                .
              </p>
            )}
          </Card>

          <Card>
            <CardHeader title="Trend" />
            <div
              role="group"
              aria-label="Date range"
              className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1"
            >
              {WEIGHT_RANGES.map((r) => (
                <Chip
                  key={r.id}
                  selected={range === r.id}
                  layoutId="weight-range"
                  onClick={() => setRange(r.id)}
                  className="shrink-0"
                >
                  {r.label}
                </Chip>
              ))}
            </div>
            {averaged.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">
                No weigh-ins in this period. Pick a longer range to see more.
              </p>
            ) : (
              <ChartFigure
                summary={`${averaged.length} ${averaged.length === 1 ? 'day' : 'days'} with a weigh-in. The solid line is the 7-day average; the faint line and dots are each day's weight.`}
                tableLabel={`Weight by day (${weightUnit})`}
                columns={['Date', `Weight (${weightUnit})`]}
                rows={averaged.slice(-TABLE_ROWS).map((p) => [p.date, p.value.toFixed(1)])}
              >
                <WeightChart points={averaged} unit={weightUnit} goal={goalDisplay} />
              </ChartFigure>
            )}
          </Card>

          <section aria-labelledby="weight-entries-h">
            <h2 id="weight-entries-h" className="mb-2 text-lg">
              Entries
            </h2>
            <WeightList
              rows={list}
              unit={weightUnit}
              onEdit={setEditing}
              onDelete={(r) => void del(r)}
            />
          </section>
        </div>
      )}

      <Sheet open={logging} onOpenChange={setLogging} title="Log weight">
        <WeightQuickAdd date={date} onDone={() => setLogging(false)} />
      </Sheet>
      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit weight"
      >
        {editing && (
          <WeightForm
            key={editing.id}
            date={editing.date}
            unit={weightUnit}
            initial={{ weightKg: editing.weightKg, time: editing.time, note: editing.note }}
            full
            submitLabel="Save changes"
            onSubmit={async (v) => {
              try {
                await update('weightLogs', editing.id, {
                  date: v.date,
                  weightKg: v.weightKg,
                  time: v.time,
                  note: v.note,
                })
              } catch {
                toast({ message: 'Could not save the change.', tone: 'error' })
                return
              }
              setEditing(null)
            }}
          />
        )}
      </Sheet>
      <ImportWeightSheet open={importing} onOpenChange={setImporting} />
    </>
  )
}
