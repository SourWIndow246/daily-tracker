import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Wallet } from 'lucide-react'
import { monthRange } from '@/core/dates'
import { useRows, useRowsInRange } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { CountUp } from '@/ui/CountUp'
import { ProgressBar } from '@/ui/ProgressBar'
import { Sheet } from '@/ui/Sheet'
import { SummaryRow } from '@/ui/SummaryRow'
import { QuickAddExpense } from './QuickAddExpense'
import { monthTotal, sumBudgets } from './logic'

const money = (n: number): string => formatMoney(Math.round(n))

/** Today row: what was spent today; adding an expense opens the usual form in a sheet. */
export function SpendToday({ date }: { date: DateKey }) {
  const { from, to } = monthRange(date)
  const expenses = useRowsInRange('expenses', from, to)
  const budgets = useRows('budgets')
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  const list = expenses ?? []
  const today = list.filter((e) => e.date === date).reduce((s, e) => s + e.amount, 0)
  const month = monthTotal(list, date)
  const limit = sumBudgets(budgets ?? [])

  let sub: string | undefined
  if (limit > 0)
    sub = `${formatMoney(month)} of ${formatMoney(limit)} this month${month > limit ? ' (over budget)' : ''}`
  else if (month !== today) sub = `${formatMoney(month)} this month`

  return (
    <Card compact>
      <SummaryRow
        onClick={() => void navigate('/money')}
        icon={Wallet}
        label="Spent today"
        value={<CountUp value={today} format={money} />}
        {...(sub ? { sub } : {})}
        action={
          <Button variant="secondary" aria-label="Add expense" onClick={() => setOpen(true)}>
            Add
          </Button>
        }
      />
      {limit > 0 && (
        <ProgressBar
          value={month}
          max={limit}
          label="This month against budget"
          warnOver
          thin
          className="mt-1"
        />
      )}
      <Sheet open={open} onOpenChange={setOpen} title="Spent money">
        <QuickAddExpense date={date} onDone={() => setOpen(false)} />
      </Sheet>
    </Card>
  )
}
