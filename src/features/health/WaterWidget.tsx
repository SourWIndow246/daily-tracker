import { useState } from 'react'
import { Droplets, Minus, Plus } from 'lucide-react'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { useToast } from '@/ui/Toast'
import { useLongPress } from '@/ui/useLongPress'
import { tap } from '@/core/haptics'
import { useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { ProgressBar } from '@/ui/ProgressBar'
import { Skeleton } from '@/ui/Skeleton'
import { TickNumber } from '@/ui/TickNumber'
import { setGlasses } from './water.actions'

const btn =
  'shadow-1 inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface-2 text-ink transition-[background-color,box-shadow,scale] duration-150 hover:bg-line hover:shadow-2 active:scale-95 active:shadow-inset disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'

/**
 * Shows the stored count (so quick-add "Water +1" and glasses synced from another device appear
 * immediately), with an optimistic value only while a tap's write is in flight.
 */
function WaterCard({ date, stored }: { date: DateKey; stored: number }) {
  const { waterGoal } = useSettings()
  // The optimistic value is shown only until the stored value moves off the one it was based on
  // (our own write landing, quick-add, or a sync), so no effect is needed to clear it.
  const [pending, setPending] = useState<{ value: number; base: number } | null>(null)
  const glasses = pending && stored === pending.base ? pending.value : stored
  const { toast, dismiss } = useToast()
  const [multiOpen, setMultiOpen] = useState(false)
  const set = (next: number) => {
    const n = Math.max(0, next)
    tap()
    setPending({ value: n, base: stored })
    setGlasses(date, n).catch(() => setPending(null))
  }
  const addMany = (count: number) => {
    const before = glasses
    set(before + count)
    setMultiOpen(false)
    const id = toast({
      message: `Added ${count} glasses`,
      action: {
        label: 'Undo',
        onClick: () => {
          dismiss(id)
          set(before)
        },
      },
    })
  }
  const press = useLongPress(() => setMultiOpen(true))
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Droplets aria-hidden="true" className="size-5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm text-ink-muted">Water</h2>
          <p
            className="tabular flex flex-wrap items-baseline gap-x-1.5 text-sm font-medium text-ink"
            aria-live="polite"
          >
            <span className="whitespace-nowrap">
              <TickNumber value={glasses} className="font-display text-xl font-semibold" /> of{' '}
              {waterGoal} glasses
            </span>
            <span className="whitespace-nowrap font-normal text-ink-muted">
              {glasses >= waterGoal ? 'Goal reached' : `${waterGoal - glasses} to go`}
            </span>
          </p>
        </div>
        <button
          type="button"
          className={btn}
          aria-label="Remove a glass"
          disabled={glasses <= 0}
          onClick={() => set(glasses - 1)}
        >
          <Minus aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          className={btn}
          aria-label="Add a glass"
          onClick={() => set(glasses + 1)}
          {...press}
        >
          <Plus aria-hidden="true" className="size-5" />
        </button>
        {/* Keyboard and screen-reader route to the multi-add menu; visible only while focused. */}
        <button
          type="button"
          className="sr-only focus:not-sr-only focus:rounded-md focus:border focus:border-line focus:bg-surface-2 focus:px-2 focus:py-3 focus:text-xs focus:font-medium"
          onClick={() => setMultiOpen(true)}
        >
          Add several glasses
        </button>
      </div>
      <ProgressBar
        value={glasses}
        max={waterGoal}
        label="Water today"
        color="sky"
        className="mt-3"
      />
      <Sheet open={multiOpen} onOpenChange={setMultiOpen} title="Add water">
        <div className="flex flex-col gap-2">
          {[2, 3].map((n) => (
            <Button
              key={n}
              variant="secondary"
              className="justify-start"
              onClick={() => addMany(n)}
            >
              <Droplets aria-hidden="true" className="size-5" />
              {`Add ${n} glasses`}
            </Button>
          ))}
        </div>
      </Sheet>
    </Card>
  )
}

export function WaterWidget({ date }: { date: DateKey }) {
  const row = useForDate('waterLogs', date)
  if (row === undefined) return <Skeleton className="h-24 w-full" />
  return <WaterCard key={date} date={date} stored={row?.glasses ?? 0} />
}
