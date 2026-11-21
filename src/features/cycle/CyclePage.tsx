import { useState } from 'react'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import { fromKey } from '@/core/dates'
import { cycleTrackerOn, useSettingsStatus } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { CycleCalendar } from './CycleCalendar'
import { CycleLegend } from './CycleLegend'
import { CycleOff } from './CycleOff'
import { LogDaySheet } from './LogDaySheet'
import { useCycle } from './cycle.data'
import { DISCLAIMER } from './cycle.labels'
import { nextPeriodPhrase, type NextPeriod } from './cycle.logic'

const rangeLabel = (n: NextPeriod): string => {
  const a = fromKey(n.from)
  const b = fromKey(n.to)
  if (n.from === n.to) return format(a, 'd MMM')
  if (a.getMonth() === b.getMonth()) return `${format(a, 'd')}-${format(b, 'd MMM')}`
  return `${format(a, 'd MMM')} to ${format(b, 'd MMM')}`
}

function Inner() {
  const { settings } = useSettingsStatus()
  const { rows, byDate, summary, projection, today } = useCycle()
  const [logging, setLogging] = useState<DateKey | null>(null)

  const { cycleDay, next } = summary
  const basis = summary.basedOnLogs
    ? `Based on your last ${summary.cyclesUsed} ${summary.cyclesUsed === 1 ? 'cycle' : 'cycles'} (about ${summary.avgCycleLength} days each).`
    : `Using a typical ${summary.avgCycleLength}-day cycle until you have logged two full cycles.`

  return (
    <>
      <PageHeader
        title="Cycle"
        subtitle="Your period and gentle estimates"
        action={
          <Button onClick={() => setLogging(today)}>
            <Plus aria-hidden="true" className="size-4" />
            Log today
          </Button>
        }
      />
      {rows === undefined ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="flex flex-col gap-4">
          <Card aria-label="Where you are in your cycle">
            {cycleDay !== null && next ? (
              <>
                <p className="font-display text-2xl font-semibold leading-tight">
                  Day {cycleDay} of your cycle
                </p>
                <p className="mt-1">
                  {nextPeriodPhrase(next)}
                  <span className="text-ink-muted"> ({rangeLabel(next)})</span>
                </p>
                <p className="mt-2 text-sm text-ink-muted">{basis}</p>
              </>
            ) : summary.stale ? (
              <p>
                Your last logged period was a while ago. Log your latest one to see predictions
                again.
              </p>
            ) : (
              <p>Log your period to see predictions. One day is enough to start.</p>
            )}
          </Card>

          <Card>
            <CycleCalendar
              byDate={byDate}
              projection={projection}
              today={today}
              weekStartsOn={settings.weekStartsOn}
              onSelect={setLogging}
            />
            <div className="mt-4">
              <CycleLegend />
            </div>
          </Card>

          <section aria-labelledby="cycle-recent-h">
            <h2 id="cycle-recent-h" className="mb-2 text-lg">
              Recent cycles
            </h2>
            {summary.cycles.length === 0 ? (
              <p className="text-sm text-ink-muted">Cycles you log will be listed here.</p>
            ) : (
              <ul
                aria-label="Recent cycles"
                className="shadow-1 m-0 list-none overflow-hidden rounded-lg border border-line bg-surface p-0"
              >
                {summary.cycles.slice(0, 6).map((c) => (
                  <li
                    key={c.start}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line px-4 py-2 last:border-b-0"
                  >
                    <span className="font-medium">
                      {format(fromKey(c.start), 'EEE d MMM yyyy')}
                    </span>
                    <span className="text-sm text-ink-muted">
                      {c.length === null ? 'Current cycle' : `Cycle ${c.length} days`}
                      {' · '}
                      {`Period ${c.periodLength} ${c.periodLength === 1 ? 'day' : 'days'}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Card>
            <CardHeader title="About these estimates" level={2} />
            <p className="text-sm text-ink-muted">{DISCLAIMER}</p>
            <p className="mt-2 text-sm text-ink-muted">
              Your cycle log stays on this device unless you sign in to sync.
            </p>
          </Card>
        </div>
      )}
      <LogDaySheet
        date={logging}
        existing={logging ? byDate.get(logging) : undefined}
        onClose={() => setLogging(null)}
      />
    </>
  )
}

export default function CyclePage() {
  const { settings, ready } = useSettingsStatus()
  if (!ready) return <Skeleton className="h-64 w-full" />
  if (!cycleTrackerOn(settings)) return <CycleOff />
  return <Inner />
}
