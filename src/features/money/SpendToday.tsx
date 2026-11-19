import { Link } from 'react-router'
import { monthRange } from '@/core/dates'
import { useRows, useRowsInRange } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { ProgressBar } from '@/ui/ProgressBar'
import { Stat } from '@/ui/Stat'
import { monthTotal, sumBudgets } from './logic'

export function SpendToday({ date }: { date: DateKey }) {
  const { from, to } = monthRange(date)
  const expenses = useRowsInRange('expenses', from, to)
  const budgets = useRows('budgets')

  const list = expenses ?? []
  const today = list.filter((e) => e.date === date).reduce((s, e) => s + e.amount, 0)
  const month = monthTotal(list, date)
  const limit = sumBudgets(budgets ?? [])

  return (
    <Card>
      <CardHeader
        level={3}
        title="Spend"
        action={
          <Link to="/money" className="inline-flex min-h-11 items-center px-2 text-sm underline">
            Details
          </Link>
        }
      />
      <Stat label="Today" value={formatMoney(today)} />
      <div className="mt-3 flex flex-col gap-1.5">
        {limit > 0 ? (
          <>
            <ProgressBar value={month} max={limit} label="This month against budget" warnOver />
            <p className="tabular text-sm text-ink-muted">
              {formatMoney(month)} of {formatMoney(limit)} this month
              {month > limit ? ' (over budget)' : ''}
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-muted">
            <span className="tabular">{formatMoney(month)}</span> this month.{' '}
            <Link to="/money/budgets" className="underline">
              Set a budget
            </Link>
          </p>
        )}
      </div>
    </Card>
  )
}
