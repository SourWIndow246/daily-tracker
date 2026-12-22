import { Trash2 } from 'lucide-react'
import type { DateKey, Nap } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { IconButton } from '@/ui/IconButton'
import { NapForm } from './NapForm'
import { fmtMinutes } from './naps.logic'
import { useDeleteWithUndo } from './useDeleteWithUndo'

/** The day's naps with a form to add another. Each change saves at once, apart from the night above it. */
export function NapSection({ date, naps }: { date: DateKey; naps: readonly Nap[] }) {
  const del = useDeleteWithUndo('naps')
  return (
    <section aria-label="Naps" className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="text-base">Naps</h3>
      <p className="text-sm text-ink-muted">Added to this day&apos;s sleep total.</p>
      {naps.length > 0 && (
        <AnimatedList
          label="Naps this day"
          items={naps}
          getKey={(n) => n.id}
          className="divide-y divide-line overflow-hidden rounded-lg border border-line"
          renderItem={(n) => (
            <div className="flex min-h-11 items-center justify-between pl-4">
              <span className="tabular">{fmtMinutes(n.minutes)}</span>
              <IconButton
                icon={Trash2}
                label={`Delete ${fmtMinutes(n.minutes)} nap`}
                onClick={() => void del(n)}
              />
            </div>
          )}
        />
      )}
      <NapForm date={date} />
    </section>
  )
}
