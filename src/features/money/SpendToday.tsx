import { monthRange } from '@/core/dates'
import { useRows, useRowsInRange } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { CountUp } from '@/ui/CountUp'
import { SectionHeader } from '@/ui/SectionHeader'
import { ProgressBar } from '@/ui/ProgressBar'
import { Stat } from '@/ui/Stat'
import { LinkButton } from './LinkButton'
import { monthTotal, sumBudgets } from './logic'

const money = (n: number): string => formatMoney(Math.round(n))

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
      <SectionHeader title="Spend" to="/money" />
      <Stat label="Today" value={<CountUp value={today} format={money} />} className="mt-2" />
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
          <>
            {month !== today && (
              <p className="text-sm text-ink-muted">
                <span className="tabular">{formatMoney(month)}</span> this month
              </p>
            )}
            <LinkButton to="/money/budgets" className="self-start">
              Set a monthly budget
            </LinkButton>
          </>
        )}
      </div>
    </Card>
  )
}
