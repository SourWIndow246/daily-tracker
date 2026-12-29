import * as haptics from '@/core/haptics'
import { create, useRows } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { useToast } from '@/ui/Toast'
import { ExpenseForm } from './ExpenseForm'
import { todayKey } from '@/core/dates'
import { allCategories, usualExpenses } from './logic'
import { createExpenseAndRecurring } from './recurring.data'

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
      allowRepeat
      usual={usualExpenses(expenses ?? [], todayKey())}
      onSubmit={async (v) => {
        const fields = {
          date,
          amount: v.amount,
          category: v.category,
          ...(v.note ? { note: v.note } : {}),
        }
        if (v.repeat) await createExpenseAndRecurring(fields, Number(date.slice(8, 10)))
        else await create('expenses', fields)
        haptics.success()
        toast(
          v.repeat
            ? `Added ${formatMoney(v.amount)} to ${v.category}, repeating monthly`
            : `Added ${formatMoney(v.amount)} to ${v.category}`,
        )
        onDone()
      }}
    />
  )
}
