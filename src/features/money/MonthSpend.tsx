import { useState } from 'react'
import { addDays, fromKey, rangeKeys, todayKey } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import type { DateKey, Expense } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { ColorDot } from '@/ui/ColorDot'
import { CountUp } from '@/ui/CountUp'
import { ProgressBar } from '@/ui/ProgressBar'
import { cn } from '@/ui/cn'
import { categoryColor, totalsByCategory } from './logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})
const money = (n: number): string => formatMoney(Math.round(n))

/** The month's total over a bar for each of its days. Point at a day, or move with the arrows, to read it. */
export function MonthSpend({
  from,
  to,
  expenses,
}: {
  from: DateKey
  to: DateKey
  expenses: readonly Expense[]
}) {
  const [at, setAt] = useState<DateKey | null>(null)
  const today = todayKey()
  const days = rangeKeys(from, to)
  const spent = new Map<DateKey, number>()
  // Rent and the like would flatten every other day, so the bars leave out what repeats each month.
  const everyday = expenses.filter((e) => !e.recurringId)
  const bills = everyday.length < expenses.length
  for (const e of everyday) spent.set(e.date, (spent.get(e.date) ?? 0) + e.amount)
  const total = expenses.reduce((s, e) => s + e.amount, 0)
  const top = Math.max(0, ...spent.values())
  const said = (k: DateKey) => `${dayFmt.format(fromKey(k))}: ${money(spent.get(k) ?? 0)}`
  const shown = at && at >= from && at <= to ? at : null
  const step = (by: number) => {
    const next = addDays(shown ?? (today >= from && today <= to ? today : from), shown ? by : 0)
    if (next >= from && next <= to) setAt(next)
  }
  return (
    <Card className="flex flex-col p-5 lg:p-6">
      <p className="text-ink-muted">Spent this month</p>
      <p className="tabular font-display text-4xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] lg:text-6xl">
        <CountUp value={total} format={money} />
      </p>
      {top > 0 && (
        <>
          <p className="tabular mt-4 min-h-6 text-sm text-ink-muted" aria-live="polite">
            {shown
              ? said(shown)
              : bills
                ? 'Each day, without recurring bills'
                : 'Each day of the month'}
          </p>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Spending by day"
            aria-valuemin={1}
            aria-valuemax={days.length}
            aria-valuenow={shown ? Number(shown.slice(8)) : 1}
            aria-valuetext={shown ? said(shown) : 'Use the arrow keys to read a day'}
            onPointerLeave={() => setAt(null)}
            onBlur={() => setAt(null)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              e.preventDefault()
              step(e.key === 'ArrowRight' ? 1 : -1)
            }}
            className="mt-2 flex min-h-36 flex-1 items-stretch rounded-md"
          >
            {days.map((k) => {
              const v = spent.get(k) ?? 0
              return (
                <span
                  key={k}
                  onPointerEnter={() => setAt(k)}
                  onPointerDown={() => setAt(k)}
                  className="flex min-w-0 flex-1 items-end px-px"
                >
                  <span
                    className={cn(
                      'w-full rounded-t-sm transition-[background-color] duration-150',
                      v === 0
                        ? 'bg-line'
                        : k === shown || (!shown && k === today)
                          ? 'bg-accent'
                          : 'bg-accent/45',
                    )}
                    style={{ height: v === 0 ? 2 : `max(4px, ${(v / top) * 100}%)` }}
                  />
                </span>
              )
            })}
          </div>
          <div
            aria-hidden="true"
            className="tabular mt-1.5 flex justify-between text-xs text-ink-muted"
          >
            <span>1</span>
            <span>{Math.ceil(days.length / 2)}</span>
            <span>{days.length}</span>
          </div>
        </>
      )}
    </Card>
  )
}

/** Where the month's money went, largest first. */
export function MonthCategories({ expenses }: { expenses: readonly Expense[] }) {
  const totals = totalsByCategory(expenses)
  const all = totals.reduce((s, t) => s + t.total, 0)
  if (all === 0) return null
  return (
    <Card>
      <CardHeader title="By category" />
      <ul className="flex flex-col gap-3.5">
        {totals.map((t) => (
          <li key={t.category} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-medium break-words">
                <ColorDot color={categoryColor(t.category)} />
                {t.category}
              </span>
              <span className="tabular shrink-0">
                {formatMoney(t.total)}{' '}
                <span className="inline-block w-10 text-right text-ink-muted">
                  {Math.round((t.total / all) * 100)}%
                </span>
              </span>
            </div>
            <ProgressBar
              value={t.total}
              max={totals[0]?.total ?? 0}
              label={`${t.category} spending`}
              color={categoryColor(t.category)}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}
