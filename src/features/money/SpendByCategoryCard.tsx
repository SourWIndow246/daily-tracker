import { useRowsInRange } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { ProgressBar } from '@/ui/ProgressBar'
import { Skeleton } from '@/ui/Skeleton'
import { totalsByCategory } from './logic'

export function SpendByCategoryCard({ range }: { range: { from: DateKey; to: DateKey } }) {
  const expenses = useRowsInRange('expenses', range.from, range.to)
  const totals = totalsByCategory(expenses ?? [])
  const top = totals[0]?.total ?? 0
  const all = totals.reduce((s, t) => s + t.total, 0)

  return (
    <Card>
      <CardHeader
        title="Spending by category"
        subtitle={expenses && all > 0 ? `${formatMoney(all)} in this period` : undefined}
      />
      {!expenses ? (
        <Skeleton className="h-24 w-full" />
      ) : totals.length === 0 ? (
        <p className="text-sm text-ink-muted">No spending logged in this period.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {totals.map((t) => (
            <li key={t.category} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{t.category}</span>
                <span className="tabular text-ink-muted">
                  {formatMoney(t.total)} · {Math.round((t.total / all) * 100)}%
                </span>
              </div>
              <ProgressBar value={t.total} max={top} label={`${t.category} spending`} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
