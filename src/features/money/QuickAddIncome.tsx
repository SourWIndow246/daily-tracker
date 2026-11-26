import * as haptics from '@/core/haptics'
import { create, useRows } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { useToast } from '@/ui/Toast'
import { allSources } from './flow.logic'
import { IncomeForm } from './IncomeForm'

export function QuickAddIncome({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const incomes = useRows('incomes')
  const { toast } = useToast()

  return (
    <IncomeForm
      date={date}
      sources={allSources(incomes ?? [])}
      submitLabel="Add income"
      onSubmit={async (v) => {
        await create('incomes', {
          date,
          amount: v.amount,
          source: v.source,
          ...(v.note ? { note: v.note } : {}),
        })
        haptics.success()
        toast(`Added ${formatMoney(v.amount)} from ${v.source}`)
        onDone()
      }}
    />
  )
}
