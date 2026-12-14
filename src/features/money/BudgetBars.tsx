import { formatMoney } from '@/core/settings'
import type { Budget } from '@/core/types'
import { ProgressBar } from '@/ui/ProgressBar'
import { ColorDot } from '@/ui/ColorDot'
import { BUDGET_STATUS } from './budgetStatus'
import { budgetStatus, categoryColor } from './logic'

/** Per-category budget bars. Status is spelled out in text and an icon, never colour alone. */
export function BudgetBars({
  budgets,
  spentByCategory,
}: {
  budgets: readonly Budget[]
  spentByCategory: ReadonlyMap<string, number>
}) {
  return (
    <ul className="flex flex-col gap-4">
      {budgets.map((b) => {
        const spent = spentByCategory.get(b.category) ?? 0
        const status = BUDGET_STATUS[budgetStatus(b, spent)]
        return (
          <li key={b.id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <ColorDot color={categoryColor(b.category)} />
                {b.category}
              </span>
              <span className="tabular text-ink-muted">
                {formatMoney(spent)} of {formatMoney(b.monthlyLimit)}
              </span>
            </div>
            <ProgressBar
              value={spent}
              max={b.monthlyLimit}
              label={`${b.category} budget`}
              color={categoryColor(b.category)}
              warnOver
            />
            <p className={`flex items-center gap-1.5 text-sm ${status.cls}`}>
              <status.Icon aria-hidden="true" className="size-4" />
              {status.text}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
