import { useMemo } from 'react'
import { Scale } from 'lucide-react'
import { fromKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { useRows } from '@/core/repo'
import { useSettingsStatus } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { WeightForm } from './WeightForm'
import { useAddWeight } from './useAddWeight'
import { formatDelta, formatWeight } from './units'
import { changeOver, dailyWeights, latestWeightKg } from './weight.logic'

const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

/** Today card: latest weight, change versus a week ago, and a one-field log. */
export function WeightWidget({ date }: { date: DateKey }) {
  const rows = useRows('weightLogs')
  const {
    settings: { weightUnit },
    ready,
  } = useSettingsStatus()
  const add = useAddWeight(date)
  const daily = useMemo(() => dailyWeights(rows ?? []), [rows])
  if (rows === undefined || !ready) return <Skeleton className="h-40 w-full" />

  const change = changeOver(daily, date)
  const latest = change?.current ?? [...daily].reverse().find((d) => d.date <= date)
  const onDay = latest?.date === date
  const prefillKg = latestWeightKg(daily, date)

  let detail: string
  if (!latest) detail = 'Not logged yet'
  else if (change) {
    const delta = formatDelta(change.deltaKg, weightUnit)
    detail = `${delta} vs 7 days ago`
  } else detail = 'Log again next week to see your change'

  return (
    <Card>
      <SectionHeader title="Weight" to="/weight" />
      <div className="mt-2 flex items-center gap-3">
        <Scale aria-hidden="true" className="size-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="tabular font-display text-2xl font-semibold leading-tight">
            {latest ? formatWeight(latest.kg, weightUnit) : 'No weight yet'}
          </p>
          <p className="text-sm text-ink-muted">
            {detail}
            {latest && !onDay ? ` · last logged ${dayFmt.format(fromKey(latest.date))}` : ''}
          </p>
        </div>
      </div>
      <div className="mt-3">
        <WeightForm
          date={date}
          unit={weightUnit}
          layout="inline"
          {...(prefillKg === undefined ? {} : { prefillKg })}
          submitLabel="Log weight"
          onSubmit={async (v) => {
            await add(v.weightKg)
            haptics.success()
          }}
        />
      </div>
    </Card>
  )
}
