import { Pencil, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import { fromKey } from '@/core/dates'
import type { WeightLog } from '@/core/types'
import { IconButton } from '@/ui/IconButton'
import { formatWeight, type WeightUnit } from './units'

interface Props {
  /** Already limited to the editable window, newest first. */
  rows: readonly WeightLog[]
  unit: WeightUnit
  onEdit: (row: WeightLog) => void
  onDelete: (row: WeightLog) => void
}

/** The last few days' weigh-ins, compact, so a mistaken entry is easy to fix. Older ones are read-only. */
export function RecentWeights({ rows, unit, onEdit, onDelete }: Props) {
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="weight-recent-h">
      <h2 id="weight-recent-h" className="text-lg">
        Recent
      </h2>
      <p className="mb-2 text-sm text-ink-muted">
        Entries from the last 3 days can be edited or deleted.
      </p>
      <ul
        aria-label="Recent weight entries"
        className="shadow-1 m-0 list-none overflow-hidden rounded-lg border border-line bg-surface p-0"
      >
        {rows.map((r) => {
          const when = format(fromKey(r.date), 'EEE d MMM')
          const label = `${formatWeight(r.weightKg, unit)} on ${when}`
          return (
            <li
              key={r.id}
              className="flex min-h-11 items-center gap-1 border-b border-line py-1 pl-4 pr-1 last:border-b-0"
            >
              <p className="min-w-0 flex-1 break-words">
                <span className="tabular font-medium">{formatWeight(r.weightKg, unit)}</span>
                <span className="text-sm text-ink-muted">
                  {' · '}
                  {when}
                  {r.time ? ` ${r.time}` : ''}
                  {r.note ? ` · ${r.note}` : ''}
                </span>
              </p>
              <IconButton icon={Pencil} label={`Edit ${label}`} onClick={() => onEdit(r)} />
              <IconButton icon={Trash2} label={`Delete ${label}`} onClick={() => onDelete(r)} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
