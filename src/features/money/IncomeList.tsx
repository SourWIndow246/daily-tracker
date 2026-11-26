import { Pencil, Trash2 } from 'lucide-react'
import { fromKey } from '@/core/dates'
import type { Income } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { ColorDot } from '@/ui/ColorDot'
import { IconButton } from '@/ui/IconButton'
import { signedMoney } from './flow.logic'
import { categoryColor, groupByDay } from './logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

export function IncomeList({
  incomes,
  onEdit,
  onDelete,
}: {
  incomes: readonly Income[]
  onEdit: (i: Income) => void
  onDelete: (i: Income) => void
}) {
  return (
    <div className="flex flex-col gap-5">
      {groupByDay(incomes).map((g) => (
        <section key={g.date} aria-label={dayFmt.format(fromKey(g.date))}>
          <h3 className="mb-1 flex items-baseline justify-between text-sm font-medium text-ink-muted">
            <span>{dayFmt.format(fromKey(g.date))}</span>
            <span className="tabular">{signedMoney(g.total, 'credit')}</span>
          </h3>
          <AnimatedList
            className="shadow-1 overflow-hidden rounded-lg border border-line bg-surface"
            itemClassName="border-b border-line last:border-b-0"
            items={g.items}
            getKey={(i) => i.id}
            renderItem={(i) => (
              <div className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-1">
                <ColorDot color={categoryColor(i.source)} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="break-words">{i.note || i.source}</p>
                  {i.note && <p className="break-words text-sm text-ink-muted">{i.source}</p>}
                </div>
                <span className="tabular shrink-0 font-medium text-success">
                  {signedMoney(i.amount, 'credit')}
                </span>
                <IconButton
                  icon={Pencil}
                  label={`Edit ${i.note || i.source} income`}
                  onClick={() => onEdit(i)}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${i.note || i.source} income`}
                  onClick={() => onDelete(i)}
                />
              </div>
            )}
          />
        </section>
      ))}
    </div>
  )
}
