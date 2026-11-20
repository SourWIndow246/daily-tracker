import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { WeightForm } from './WeightForm'
import { useAddWeight } from './useAddWeight'

/** Quick-add sheet form: just the number, for the selected day. */
export function WeightQuickAdd({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const { weightUnit } = useSettings()
  const add = useAddWeight(date)
  return (
    <WeightForm
      date={date}
      unit={weightUnit}
      submitLabel="Log weight"
      onSubmit={async (v) => {
        await add(v.weightKg)
        onDone()
      }}
    />
  )
}
