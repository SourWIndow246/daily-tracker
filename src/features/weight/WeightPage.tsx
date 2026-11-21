import { lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Minus, Plus, RotateCcw, Scale, Upload } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, todayKey } from '@/core/dates'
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
import { IconButton } from '@/ui/IconButton'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { useToast } from '@/ui/Toast'
import { ImportWeightSheet } from './ImportWeightSheet'
import { WeightForm } from './WeightForm'
import { RecentWeights } from './RecentWeights'
import { ZoomSurface } from './ZoomSurface'
import { useZoomDomain, zoomStep } from './useZoomDomain'
import { rangeDomain, type Domain } from './weight.zoom'
import { WeightQuickAdd } from './WeightQuickAdd'
import { displayValue, formatDelta, formatNumber, formatWeight } from './units'
import {
  WEIGHT_RANGES,
  canEditWeight,
  changeOver,
  dailyWeights,
  daysBetween,
  movingAverage,
  newestFirst,
  type RangeId,
} from './weight.logic'

const WeightChart = lazy(() => import('./WeightChart'))

/** Rows in the screen-reader copy of the chart (the visible window, newest). */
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
  const today = todayKey()
  // Only the last few days can be changed; older entries are history.
  const recent = useMemo(
    () => newestFirst(rows ?? []).filter((r) => canEditWeight(r.date, today)),
    [rows, today],
  )
  // The average is computed over the whole history so the first points of a window are not skewed.
  const all = useMemo(() => {
    const avg = new Map(movingAverage(daily).map((p) => [p.date, p.avg]))
    return daily.map((d) => ({
      date: d.date,
      value: displayValue(d.kg, weightUnit),
      avg: displayValue(avg.get(d.date) ?? d.kg, weightUnit),
    }))
  }, [daily, weightUnit])
  const first = daily[0]?.date
  const last = daily[daily.length - 1]?.date
  const todayN = daysBetween('1970-01-01', today)
  const bounds = useMemo<Domain>(
    () => [
      first ? daysBetween('1970-01-01', first) : todayN,
      Math.max(last ? daysBetween('1970-01-01', last) : todayN, todayN),
    ],
    [first, last, todayN],
  )
  const home = useMemo(() => rangeDomain(range, todayN, bounds), [range, todayN, bounds])
  const zoom = useZoomDomain(home, bounds)
  // A zoom button that hits its limit becomes disabled and drops keyboard focus; hand it to Reset.
  const zoomGroup = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const group = zoomGroup.current
    if (!group || document.activeElement !== document.body) return
    if (zoom.canZoomIn && zoom.canZoomOut) return
    group.querySelector<HTMLButtonElement>('button[aria-label="Reset zoom"]')?.focus()
  }, [zoom.canZoomIn, zoom.canZoomOut])
  const visible = useMemo(
    () =>
      all.filter((p) => {
        const n = daysBetween('1970-01-01', p.date)
        return n >= zoom.domain[0] && n <= zoom.domain[1]
      }),
    [all, zoom.domain],
  )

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
                <Link to="/settings/goals" className="text-accent underline underline-offset-2">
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
            <div className="mb-2 flex items-center justify-end gap-2">
              <div
                ref={zoomGroup}
                role="group"
                aria-label="Zoom"
                className="flex shrink-0 items-center"
              >
                <IconButton
                  icon={Minus}
                  label="Zoom out"
                  disabled={!zoom.canZoomOut}
                  onClick={() => zoomStep(zoom, -1)}
                />
                <IconButton
                  icon={Plus}
                  label="Zoom in"
                  disabled={!zoom.canZoomIn}
                  onClick={() => zoomStep(zoom, 1)}
                />
                <IconButton icon={RotateCcw} label="Reset zoom" onClick={zoom.reset} />
              </div>
            </div>
            <ChartFigure
              summary={`${visible.length} ${visible.length === 1 ? 'day' : 'days'} with a weigh-in in view. The solid line is the 7-day average; the faint line and dots are each day's weight.`}
              tableLabel={`Weight by day (${weightUnit})`}
              columns={['Date', `Weight (${weightUnit})`]}
              rows={visible.slice(-TABLE_ROWS).map((p) => [p.date, p.value.toFixed(1)])}
            >
              <ZoomSurface controls={zoom}>
                <WeightChart
                  points={all}
                  domain={zoom.domain}
                  unit={weightUnit}
                  goal={goalDisplay}
                />
              </ZoomSurface>
            </ChartFigure>
            <p className="mt-2 text-xs text-ink-muted">
              Pinch or Ctrl + scroll to zoom, drag to pan.
            </p>
            <p className="sr-only" aria-live="polite">
              {`${visible.length} ${visible.length === 1 ? 'weigh-in' : 'weigh-ins'} in view`}
            </p>
          </Card>

          <RecentWeights
            rows={recent}
            unit={weightUnit}
            onEdit={setEditing}
            onDelete={(r) => void del(r)}
          />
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
            minDate={addDays(today, -2)}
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
