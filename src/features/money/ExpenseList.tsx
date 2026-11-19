import { Pencil, Trash2 } from 'lucide-react'
import { fromKey } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import type { Expense } from '@/core/types'
import { IconButton } from '@/ui/IconButton'
import { groupByDay } from './logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

export function ExpenseList({
  expenses,
  onEdit,
  onDelete,
}: {
  expenses: readonly Expense[]
  onEdit: (e: Expense) => void
  onDelete: (e: Expense) => void
}) {
  return (
    <div className="flex flex-col gap-5">
      {groupByDay(expenses).map((g) => (
        <section key={g.date} aria-label={dayFmt.format(fromKey(g.date))}>
          <h3 className="mb-1 flex items-baseline justify-between text-sm font-medium text-ink-muted">
            <span>{dayFmt.format(fromKey(g.date))}</span>
            <span className="tabular">{formatMoney(g.total)}</span>
          </h3>
          <ul className="divide-y divide-line shadow-1 rounded-lg border border-line bg-surface">
            {g.items.map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-1 pl-4 pr-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{e.note || e.category}</p>
                  {e.note && <p className="text-sm text-ink-muted">{e.category}</p>}
                </div>
                <span className="tabular font-medium">{formatMoney(e.amount)}</span>
                <IconButton
                  icon={Pencil}
                  label={`Edit ${e.note || e.category} expense`}
                  onClick={() => onEdit(e)}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${e.note || e.category} expense`}
                  onClick={() => onDelete(e)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
