import * as haptics from '@/core/haptics'
import { create, useRows } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { useToast } from '@/ui/Toast'
import { ExpenseForm } from './ExpenseForm'
import { allCategories } from './logic'

export function QuickAddExpense({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const expenses = useRows('expenses')
  const budgets = useRows('budgets')
  const { toast } = useToast()
  const categories = allCategories(expenses ?? [], budgets ?? [])

  return (
    <ExpenseForm
      date={date}
      categories={categories}
      submitLabel="Add expense"
      onSubmit={async (v) => {
        await create('expenses', {
          date,
          amount: v.amount,
          category: v.category,
          ...(v.note ? { note: v.note } : {}),
        })
        haptics.success()
        toast(`Added ${formatMoney(v.amount)} to ${v.category}`)
        onDone()
      }}
    />
  )
}
