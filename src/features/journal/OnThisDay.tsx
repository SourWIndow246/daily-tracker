import { useState } from 'react'
import { ChevronDown, History } from 'lucide-react'
import { fromKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { Expand } from '@/ui/Expand'
import { SafeMarkdown } from '@/ui/SafeMarkdown'
import type { OnThisDayItem } from './onThisDay.logic'
import { useOnThisDay } from './useOnThisDay'

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

function Item({ item, quiet }: { item: OnThisDayItem; quiet?: boolean }) {
  const [open, setOpen] = useState(false)
  const full = dateFmt.format(fromKey(item.date))
  const panel = `otd-${item.date}`
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex w-full items-center gap-2 rounded-md text-left',
          quiet ? 'min-h-11 text-sm text-ink-muted' : 'min-h-12 py-2',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className={cn(!quiet && 'font-medium')}>{item.label}</span>
          <span className={cn('block', quiet ? 'sr-only' : 'text-sm text-ink-muted')}>{full}</span>
          {quiet && <span aria-hidden="true">{`, you wrote an entry`}</span>}
        </span>
        <span className="text-sm font-medium text-accent">{open ? 'Hide' : 'Read'}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-ink-muted transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>
      <Expand show={open} id={panel} open={0.2}>
        <div className="pb-3">
          {quiet && <p className="mb-1 text-sm text-ink-muted">{full}</p>}
          <SafeMarkdown source={item.entry.body} />
        </div>
      </Expand>
    </li>
  )
}

/** Journal page: a section of the old entries, each readable in full. Renders nothing when there are none. */
export function OnThisDaySection({ date }: { date: DateKey }) {
  const items = useOnThisDay(date)
  if (!items || items.length === 0) return null
  return (
    <section aria-labelledby="otd-h" className="mt-8 flex flex-col gap-1">
      <h2 id="otd-h" className="flex items-center gap-2 text-lg">
        <History aria-hidden="true" className="size-5 text-accent" />
        On this day
      </h2>
      <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-lg border border-line bg-surface px-4 p-0">
        {items.map((i) => (
          <Item key={i.date} item={i} />
        ))}
      </ul>
    </section>
  )
}

/** Today: one quiet line per match under the journal row, nothing at all otherwise. */
export function OnThisDayLine({ date }: { date: DateKey }) {
  const items = useOnThisDay(date)
  if (!items || items.length === 0) return null
  return (
    <div className="mt-1 border-t border-line pt-1">
      <p className="sr-only">On this day</p>
      <ul className="m-0 list-none p-0">
        {items.map((i) => (
          <Item key={i.date} item={i} quiet />
        ))}
      </ul>
    </div>
  )
}
