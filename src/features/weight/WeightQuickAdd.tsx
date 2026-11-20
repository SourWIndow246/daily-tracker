import { useMemo } from 'react'
import { useRows } from '@/core/repo'
import { useSettingsStatus } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Skeleton } from '@/ui/Skeleton'
import { WeightForm } from './WeightForm'
import { useAddWeight } from './useAddWeight'
import { dailyWeights, latestWeightKg } from './weight.logic'

/** Quick-add sheet form: the number (prefilled with the latest weigh-in), for the selected day. */
export function WeightQuickAdd({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const {
    settings: { weightUnit },
    ready,
  } = useSettingsStatus()
  const add = useAddWeight(date)
  const rows = useRows('weightLogs')
  const daily = useMemo(() => dailyWeights(rows ?? []), [rows])
  if (rows === undefined || !ready) return <Skeleton className="h-24 w-full" />
  const prefillKg = latestWeightKg(daily, date)
  return (
    <WeightForm
      date={date}
      unit={weightUnit}
      autoSelect
      {...(prefillKg === undefined ? {} : { prefillKg })}
      submitLabel="Log weight"
      onSubmit={async (v) => {
        await add(v.weightKg)
        onDone()
      }}
    />
  )
}
