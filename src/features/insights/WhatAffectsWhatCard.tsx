import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { addDays, todayKey } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { UnlockProgress } from '@/features/health/UnlockProgress'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Expand } from '@/ui/Expand'
import { cn } from '@/ui/cn'
import { plural } from '@/ui/plural'
import { Skeleton } from '@/ui/Skeleton'
import {
  EXPLAINER,
  insightsFor,
  MIN_TOTAL_DAYS,
  type Finding,
  type GroupStats,
} from './affects.logic'
import { useAffectsData } from './useAffectsData'

const WINDOW_DAYS = 90

function Group({ g }: { g: GroupStats }) {
  return (
    <div className="rounded-md bg-surface-2 p-3">
      <p className="text-sm text-ink-muted">{g.label}</p>
      <p className="tabular text-base font-medium">{g.text}</p>
      <p className="tabular text-sm text-ink-muted">{plural(g.n, 'day')}</p>
    </div>
  )
}

function FindingRow({ finding }: { finding: Finding }) {
  const [open, setOpen] = useState(false)
  const panel = `finding-${finding.id}`
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-start gap-2 py-3 text-left"
      >
        <span className="min-w-0 flex-1">{finding.sentence}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'mt-1 size-4 shrink-0 text-ink-muted transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
        <span className="sr-only">{open ? 'Hide the numbers' : 'Show the numbers'}</span>
      </button>
      <Expand show={open} id={panel}>
        <div className="grid grid-cols-2 gap-2 pb-3">
          <Group g={finding.yes} />
          <Group g={finding.no} />
        </div>
      </Expand>
    </li>
  )
}

/** Plain-sentence patterns across the last 90 days, worked out on this device. */
export function WhatAffectsWhatCard() {
  const settings = useSettings()
  const today = todayKey()
  const from = addDays(today, -(WINDOW_DAYS - 1))
  const data = useAffectsData(from, today)
  const result = useMemo(
    () => (data ? insightsFor(from, today, data, settings) : undefined),
    [data, from, today, settings],
  )
  return (
    <Card>
      <CardHeader title="What affects what" subtitle="Patterns in your own days" />
      {result === undefined ? (
        <Skeleton className="h-24 w-full" />
      ) : result.trackedDays < MIN_TOTAL_DAYS ? (
        <UnlockProgress
          count={result.trackedDays}
          needed={MIN_TOTAL_DAYS}
          what="what affects what"
        />
      ) : result.findings.length === 0 ? (
        <EmptyState
          title="Nothing stands out yet"
          description="Your days look pretty steady. As you log more, clear patterns will show up here."
        />
      ) : (
        <>
          <ul className="m-0 list-none p-0">
            {result.findings.map((f) => (
              <FindingRow key={f.id} finding={f} />
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-muted">
            <span className="font-medium">How this is worked out.</span> {EXPLAINER}
          </p>
        </>
      )}
    </Card>
  )
}
