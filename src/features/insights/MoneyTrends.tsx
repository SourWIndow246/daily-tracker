import { useMemo, type ReactNode } from 'react'
import { todayKey } from '@/core/dates'
import { formatMoney, useSettings } from '@/core/settings'
import { ChartFigure, TrendChartLazy } from '@/features/health/ChartFigure'
import { MIN_TREND_DAYS } from '@/features/health/constants'
import { dayLabel } from '@/features/health/range'
import { StatNumber } from '@/features/health/StatNumber'
import { UnlockProgress } from '@/features/health/UnlockProgress'
import { BUDGET_STATUS, HEADING_OVER } from '@/features/money/budgetStatus'
import { categoryColor } from '@/features/money/logic'
import { Card, CardHeader } from '@/ui/Card'
import { ColorDot } from '@/ui/ColorDot'
import { ProgressBar } from '@/ui/ProgressBar'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { rangeKeys } from '@/core/dates'
import type { DateRange } from './insights.logic'
import {
  budgetMonth,
  dailySpend,
  categoryBreakdown,
  incomeVsSpending,
  periodName,
  recurringSplit,
  spendSentence,
  summarizeSpending,
  topExpenses,
  weekdayPattern,
  type Change,
} from './money.logic'
import { useMoneyTrendsData } from './useMoneyTrendsData'

/** Averages read better without paise: round minor units to a whole rupee. */
const wholeUnits = (minor: number) => Math.round(minor / 100) * 100

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "↑ 18% vs the previous 30 days": the arrow is decoration, the words carry the meaning. */
function ChangeText({
  change,
  previous,
  className,
}: {
  change: Change
  /** Name of the earlier period, e.g. "the previous 30 days". */
  previous: string
  className?: string
}) {
  const { direction, percent } = change
  if (direction === 'none') return null
  const arrow = direction === 'up' ? '↑' : direction === 'down' ? '↓' : '→'
  const text =
    direction === 'new'
      ? `New, nothing in ${previous}`
      : direction === 'same'
        ? `About the same as ${previous}`
        : `${percent}% vs ${previous}`
  return (
    <span className={className}>
      {direction !== 'new' && (
        <span
          role="img"
          aria-label={direction === 'up' ? 'Up' : direction === 'down' ? 'Down' : 'Same'}
        >
          {arrow}
        </span>
      )}{' '}
      {text}
    </span>
  )
}

const empty = (text: string): ReactNode => <p className="text-sm text-ink-muted">{text}</p>

export function MoneyTrends({ range }: { range: DateRange }) {
  const settings = useSettings()
  const today = todayKey()
  const data = useMoneyTrendsData(range, today)
  const days = rangeKeys(range.from, range.to).length
  const previous = `the previous ${periodName(days)}`

  const model = useMemo(() => {
    if (!data) return null
    return {
      summary: summarizeSpending(data.expenses, range),
      daily: dailySpend(data.expenses, range),
      flow: incomeVsSpending(data.incomes, data.expenses, range),
      categories: categoryBreakdown(data.expenses, range),
      budgets: budgetMonth(data.budgets, data.expenses, today),
      split: recurringSplit(data.expenses, data.recurrings, range),
      weekdays: weekdayPattern(data.expenses, range, settings.weekStartsOn),
      top: topExpenses(data.expenses, range),
    }
  }, [data, range, today, settings.weekStartsOn])

  if (!model) return <Skeleton className="h-64 w-full" />
  const { summary, daily, flow, categories, budgets, split, weekdays, top } = model
  const hasSpending = summary.total > 0

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Spending" level={3} />
        <div className="mb-3 grid grid-cols-2 gap-x-6 gap-y-4">
          <Stat label="Spent" value={<StatNumber value={summary.total} format={formatMoney} />} />
          <Stat
            label="Average per day"
            value={formatMoney(summary.averagePerDay)}
            hint={`across ${days} days`}
          />
          <Stat
            label="Biggest day"
            value={summary.biggestDay ? formatMoney(summary.biggestDay.amount) : '-'}
            hint={summary.biggestDay ? dayLabel(summary.biggestDay.date) : undefined}
          />
          <Stat label="Days with spending" value={String(summary.daysWithSpending)} />
        </div>
        <p className="mb-3 text-sm">
          {spendSentence(summary, formatMoney)}{' '}
          <ChangeText
            change={summary.change}
            previous={previous}
            className="tabular whitespace-nowrap font-medium"
          />
        </p>
        {daily.length < MIN_TREND_DAYS ? (
          <UnlockProgress count={daily.length} what="your spending trend" />
        ) : (
          <ChartFigure
            summary={`You spent ${formatMoney(summary.total)} across ${daily.length} days.`}
            tableLabel="Spending by day"
            columns={['Day', 'Spent']}
            rows={daily.map((d) => [dayLabel(d.date), formatMoney(d.value)])}
          >
            <TrendChartLazy
              kind="bar"
              color="orange"
              compactY
              name="Spent"
              data={daily.map((d) => ({ x: dayLabel(d.date), y: Math.round(d.value) / 100 }))}
            />
          </ChartFigure>
        )}
      </Card>

      <Card>
        <CardHeader title="Spending vs income" level={3} />
        {flow.income === 0 ? (
          empty(
            hasSpending
              ? 'No income logged in this range. Add your income on the Money page to see what you save.'
              : 'No income or spending logged in this range.',
          )
        ) : (
          <>
            <div className="mb-3 grid grid-cols-2 gap-x-6 gap-y-4">
              <Stat label="Income" value={formatMoney(flow.income)} />
              <Stat label="Spent" value={formatMoney(flow.spent)} />
              <Stat
                label={flow.net >= 0 ? 'Saved' : 'Overspent'}
                value={formatMoney(Math.abs(flow.net))}
              />
              <Stat
                label="Savings rate"
                value={flow.savingsRate === null ? '-' : `${flow.savingsRate}%`}
                hint={flow.net >= 0 ? 'of income kept' : 'spent more than you earned'}
              />
            </div>
            <ProgressBar
              value={flow.spent}
              max={flow.income}
              label="Spending as a share of income"
              warnOver
            />
            <p className="mt-2 text-sm text-ink-muted">
              {flow.net >= 0
                ? `You earned ${formatMoney(flow.income)} and spent ${formatMoney(flow.spent)}, so you kept ${formatMoney(flow.net)}.`
                : `You earned ${formatMoney(flow.income)} but spent ${formatMoney(flow.spent)}, ${formatMoney(-flow.net)} more.`}
            </p>
          </>
        )}
      </Card>

      <Card>
        <CardHeader title="By category" level={3} />
        {categories.rows.length === 0 ? (
          empty('No spending logged in this range.')
        ) : (
          <>
            {(categories.biggestRiser || categories.biggestFaller) && (
              <dl className="mb-4 grid gap-3 rounded-md bg-surface-2 p-3 text-sm">
                {categories.biggestRiser && (
                  <div>
                    <dt className="text-ink-muted">Biggest riser</dt>
                    <dd className="break-words font-medium">
                      {categories.biggestRiser.category}:{' '}
                      <span className="tabular">
                        up {formatMoney(categories.biggestRiser.change.delta)}
                      </span>
                      {categories.biggestRiser.change.direction === 'new'
                        ? ' (new)'
                        : ` (↑ ${categories.biggestRiser.change.percent}%)`}
                    </dd>
                  </div>
                )}
                {categories.biggestFaller && (
                  <div>
                    <dt className="text-ink-muted">Biggest faller</dt>
                    <dd className="break-words font-medium">
                      {categories.biggestFaller.category}:{' '}
                      <span className="tabular">
                        down {formatMoney(-categories.biggestFaller.change.delta)}
                      </span>{' '}
                      (↓ {categories.biggestFaller.change.percent}%)
                    </dd>
                  </div>
                )}
              </dl>
            )}
            <ul className="flex flex-col gap-4">
              {categories.rows.map((r) => (
                <li key={r.category} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-baseline gap-2 font-medium">
                      <ColorDot color={categoryColor(r.category)} className="translate-y-px" />
                      <span className="min-w-0 break-words">{r.category}</span>
                    </span>
                    <span className="tabular shrink-0 text-ink-muted">
                      {formatMoney(r.total)} · {r.share}%
                    </span>
                  </div>
                  <ProgressBar
                    value={r.total}
                    max={summary.total}
                    label={`${r.category} share of spending`}
                    color={categoryColor(r.category)}
                    thin
                  />
                  <p className="tabular text-sm text-ink-muted">
                    {r.change.direction === 'none' ? (
                      'Nothing in either period'
                    ) : r.total === 0 ? (
                      <>
                        <span aria-hidden="true">↓ </span>Nothing this time,{' '}
                        {formatMoney(r.previousTotal)} in {previous}
                      </>
                    ) : (
                      <ChangeText change={r.change} previous={previous} />
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {budgets.rows.length > 0 && (
        <Card>
          <CardHeader
            title="Budgets this month"
            subtitle={`Day ${budgets.dayOfMonth} of ${budgets.daysInMonth}`}
            level={3}
          />
          <ul className="flex flex-col gap-4">
            {budgets.rows.map((b) => {
              // Spent so far can be under the limit while the pace heads over it: say so, not 'On track'.
              const status =
                b.status !== 'over' && b.projectedOver ? HEADING_OVER : BUDGET_STATUS[b.status]
              return (
                <li key={b.id} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-baseline gap-2 font-medium">
                      <ColorDot color={categoryColor(b.category)} className="translate-y-px" />
                      <span className="min-w-0 break-words">{b.category}</span>
                    </span>
                    <span className="tabular shrink-0 text-ink-muted">
                      {formatMoney(b.spent)} of {formatMoney(b.limit)}
                    </span>
                  </div>
                  <ProgressBar
                    value={b.spent}
                    max={b.limit}
                    label={`${b.category} budget`}
                    color={categoryColor(b.category)}
                    warnOver
                  />
                  <p className={`flex items-center gap-1.5 text-sm ${status.cls}`}>
                    <status.Icon aria-hidden="true" className="size-4 shrink-0" />
                    {status.text}
                  </p>
                  <p className="tabular text-sm text-ink-muted">
                    {b.projected === null
                      ? 'Too early in the month to project.'
                      : b.projectedOver
                        ? `At this pace you will spend ${formatMoney(b.projected)} by month end, ${formatMoney(b.projected - b.limit)} over.`
                        : `At this pace you will spend ${formatMoney(b.projected)} by month end, within your limit.`}
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title="Recurring vs one-off" level={3} />
        {!hasSpending && split.items.length === 0 ? (
          empty('No spending logged in this range.')
        ) : (
          <>
            {hasSpending && (
              <>
                <div className="mb-3 grid grid-cols-2 gap-x-6 gap-y-4">
                  <Stat
                    label="Recurring"
                    value={formatMoney(split.recurring)}
                    hint={`${split.recurringShare}% of spending`}
                  />
                  <Stat
                    label="One-off"
                    value={formatMoney(split.oneOff)}
                    hint={`${100 - split.recurringShare}% of spending`}
                  />
                </div>
                <ProgressBar
                  value={split.recurring}
                  max={summary.total}
                  label="Recurring share of spending"
                />
              </>
            )}
            <h4 className="mb-2 mt-4 text-sm font-medium">
              Your recurring payments
              {split.items.length > 0 && (
                <span className="tabular font-normal text-ink-muted">
                  {' '}
                  · {formatMoney(split.monthlyTotal)} a month
                </span>
              )}
            </h4>
            {split.items.length === 0 ? (
              empty('You have no active recurring payments.')
            ) : (
              <ul className="flex flex-col gap-2">
                {split.items.map((i) => (
                  <li key={i.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words">
                      {i.label}
                      {i.label !== i.category && (
                        <span className="text-ink-muted"> · {i.category}</span>
                      )}
                    </span>
                    <span className="tabular shrink-0">{formatMoney(i.monthly)} a month</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      <Card>
        <CardHeader title="Patterns" level={3} />
        {!hasSpending ? (
          empty('No spending logged in this range.')
        ) : (
          <>
            <h4 className="mb-2 text-sm font-medium">Spending by weekday</h4>
            {summary.daysWithSpending < MIN_TREND_DAYS ? (
              <UnlockProgress count={summary.daysWithSpending} what="your weekday pattern" />
            ) : (
              <ChartFigure
                summary={
                  weekdays.top
                    ? `You spend the most on ${WEEKDAYS[weekdays.top.weekday]}s, ${formatMoney(wholeUnits(weekdays.top.average))} on average.`
                    : 'No weekday stands out.'
                }
                tableLabel="Average spending by weekday"
                columns={['Weekday', 'Average spent']}
                rows={weekdays.days.map((d) => [
                  WEEKDAYS[d.weekday] ?? '',
                  formatMoney(wholeUnits(d.average)),
                ])}
              >
                <TrendChartLazy
                  kind="bar"
                  color="orange"
                  compactY
                  name="Average spent"
                  data={weekdays.days.map((d) => ({
                    x: (WEEKDAYS[d.weekday] ?? '').slice(0, 3),
                    y: Math.round(d.average) / 100,
                  }))}
                />
              </ChartFigure>
            )}
            <h4 className="mb-2 mt-5 text-sm font-medium">Biggest expenses</h4>
            <ol className="flex flex-col gap-3">
              {top.map((e, i) => (
                <li key={e.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="block break-words font-medium">
                      {i + 1}. {e.note?.trim() || e.category}
                    </span>
                    <span className="block break-words text-ink-muted">
                      {e.note?.trim() ? `${e.category} · ` : ''}
                      {dayLabel(e.date)}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-medium">{formatMoney(e.amount)}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </Card>
    </div>
  )
}
