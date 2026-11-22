import { Pencil, Repeat, Trash2 } from 'lucide-react'
import { fromKey } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import type { Expense } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { ColorDot } from '@/ui/ColorDot'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import { categoryColor, groupByDay } from './logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

export function ExpenseList({
  expenses,
  onEdit,
  onDelete,
  highlightIds,
}: {
  /** `recurringId` is set on expenses a recurring one posted. */
  expenses: readonly (Expense & { recurringId?: string | null })[]
  /** Freshly auto-posted ids: they get one quiet highlight fade. */
  highlightIds?: ReadonlySet<string>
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
          <AnimatedList
            className="shadow-1 overflow-hidden rounded-lg border border-line bg-surface"
            itemClassName="border-b border-line last:border-b-0"
            items={g.items}
            getKey={(e) => e.id}
            renderItem={(e) => (
              <div
                className={cn(
                  'flex min-h-14 items-center gap-3 py-2 pl-4 pr-1',
                  highlightIds?.has(e.id) && 'post-highlight',
                )}
              >
                <ColorDot color={categoryColor(e.category)} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="break-words">{e.note || e.category}</p>
                  {e.note && <p className="text-sm text-ink-muted">{e.category}</p>}
                </div>
                {(e as { recurringId?: string | null }).recurringId && (
                  <Repeat
                    role="img"
                    aria-label="Repeats monthly"
                    className="size-4 shrink-0 text-ink-muted"
                  />
                )}
                <span className="tabular shrink-0 font-medium">{formatMoney(e.amount)}</span>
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
              </div>
            )}
          />
        </section>
      ))}
    </div>
  )
}
