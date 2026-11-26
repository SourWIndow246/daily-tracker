import { ArrowLeftRight } from 'lucide-react'
import { fromKey } from '@/core/dates'
import type { Expense, Income } from '@/core/types'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { CountUp } from '@/ui/CountUp'
import { EmptyState } from '@/ui/EmptyState'
import { Stat } from '@/ui/Stat'
import { flowLedger, flowTotals, signedMoney, signedNet } from './flow.logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const netTone = (n: number) => (n > 0 ? 'text-success' : n < 0 ? 'text-danger' : 'text-ink')

/** Total flow of money for the month: credits (+), debits (-, the expenses) and the net of both. */
export function FlowTab({
  expenses,
  incomes,
}: {
  expenses: readonly Expense[]
  incomes: readonly Income[]
}) {
  const totals = flowTotals(expenses, incomes)
  const days = flowLedger(expenses, incomes)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid grid-cols-2 gap-4">
          <Stat
            label="Money in"
            className="text-success"
            value={
              <CountUp value={totals.credit} format={(n) => signedMoney(Math.round(n), 'credit')} />
            }
          />
          <Stat
            label="Money out"
            className="text-danger"
            value={
              <CountUp value={totals.debit} format={(n) => signedMoney(Math.round(n), 'debit')} />
            }
          />
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <Stat
            label="Net this month"
            className={netTone(totals.net)}
            value={<CountUp value={totals.net} format={(n) => signedNet(Math.round(n))} />}
            hint={
              totals.net > 0
                ? 'More came in than went out.'
                : totals.net < 0
                  ? 'More went out than came in.'
                  : 'In and out are even.'
            }
          />
        </div>
      </Card>

      <section aria-labelledby="flow-h">
        <h2 id="flow-h" className="mb-2 text-lg">
          Day by day
        </h2>
        {days.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No money moved this month"
            description="Add an expense or income and each day will show up here."
          />
        ) : (
          <div className="flex flex-col gap-5">
            {days.map((d) => (
              <section key={d.date} aria-label={dayFmt.format(fromKey(d.date))}>
                <h3 className="mb-1 flex items-baseline justify-between gap-3 text-sm font-medium text-ink-muted">
                  <span>{dayFmt.format(fromKey(d.date))}</span>
                  <span className="text-right">
                    <span className={cn('tabular', netTone(d.net))}>
                      <span className="sr-only">Day net </span>
                      {signedNet(d.net)}
                    </span>
                    <span className="tabular block text-xs font-normal">
                      Running {signedNet(d.running)}
                    </span>
                  </span>
                </h3>
                <ul className="shadow-1 overflow-hidden rounded-lg border border-line bg-surface">
                  {d.entries.map((e) => (
                    <li
                      key={e.id}
                      className="flex min-h-12 items-center gap-3 border-b border-line py-2 pl-4 pr-4 last:border-b-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words">{e.label}</p>
                        <p className="break-words text-sm text-ink-muted">
                          {e.kind === 'credit' ? 'Income' : 'Expense'}
                          {e.detail ? ` · ${e.detail}` : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'tabular shrink-0 font-medium',
                          e.kind === 'credit' ? 'text-success' : 'text-danger',
                        )}
                      >
                        {signedMoney(e.amount, e.kind)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
