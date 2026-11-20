import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import { fromKey } from '@/core/dates'
import type { WeightLog } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { formatWeight, type WeightUnit } from './units'

const PAGE = 20

interface Props {
  /** Newest first. */
  rows: readonly WeightLog[]
  unit: WeightUnit
  onEdit: (row: WeightLog) => void
  onDelete: (row: WeightLog) => void
}

/** Every weigh-in, newest first, 20 at a time, each with edit and delete. */
export function WeightList({ rows, unit, onEdit, onDelete }: Props) {
  const [shown, setShown] = useState(PAGE)
  const visible = rows.slice(0, shown)
  const remaining = rows.length - visible.length
  return (
    <div className="flex flex-col gap-2">
      <AnimatedList
        label="Weight entries"
        items={visible}
        getKey={(r) => r.id}
        className="shadow-1 m-0 list-none overflow-hidden rounded-lg border border-line bg-surface p-0"
        itemClassName="border-b border-line last:border-b-0"
        renderItem={(r) => {
          const when = format(fromKey(r.date), 'EEE d MMM yyyy')
          const label = `${formatWeight(r.weightKg, unit)} on ${when}`
          return (
            <div className="flex min-h-14 items-center gap-2 py-1 pl-4 pr-1">
              <div className="min-w-0 flex-1">
                <p className="tabular font-medium">{formatWeight(r.weightKg, unit)}</p>
                <p className="truncate text-sm text-ink-muted">
                  {when}
                  {r.time ? ` · ${r.time}` : ''}
                  {r.source === 'import' ? ' · imported' : ''}
                  {r.note ? ` · ${r.note}` : ''}
                </p>
              </div>
              <IconButton icon={Pencil} label={`Edit ${label}`} onClick={() => onEdit(r)} />
              <IconButton icon={Trash2} label={`Delete ${label}`} onClick={() => onDelete(r)} />
            </div>
          )
        }}
      />
      {remaining > 0 && (
        <Button variant="ghost" className="self-center" onClick={() => setShown((n) => n + PAGE)}>
          Show more ({remaining})
        </Button>
      )}
    </div>
  )
}
