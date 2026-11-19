import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { upsertForDate, useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { ProgressRing } from '@/ui/ProgressRing'
import { Skeleton } from '@/ui/Skeleton'
import { TickNumber } from '@/ui/TickNumber'

const btn =
  'shadow-1 inline-flex size-14 items-center justify-center rounded-full border border-line bg-surface-2 text-ink transition-[background-color,box-shadow,scale] duration-150 hover:bg-line hover:shadow-2 active:scale-95 active:shadow-inset disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'

function WaterCard({ date, initial }: { date: DateKey; initial: number }) {
  const { waterGoal } = useSettings()
  const [glasses, setGlasses] = useState(initial)
  const set = (next: number) => {
    const n = Math.max(0, next)
    setGlasses(n)
    void upsertForDate('waterLogs', date, { date, glasses: n })
  }
  return (
    <Card>
      <h2 className="mb-3 text-lg leading-snug">Water</h2>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className={btn}
          aria-label="Remove a glass"
          disabled={glasses <= 0}
          onClick={() => set(glasses - 1)}
        >
          <Minus aria-hidden="true" className="size-6" />
        </button>
        <ProgressRing value={glasses} max={waterGoal} label="Water today" size={96}>
          <span aria-live="polite">
            <TickNumber value={glasses} />/{waterGoal}
          </span>
        </ProgressRing>
        <button
          type="button"
          className={btn}
          aria-label="Add a glass"
          onClick={() => set(glasses + 1)}
        >
          <Plus aria-hidden="true" className="size-6" />
        </button>
      </div>
      <p className="mt-2 text-center text-sm text-ink-muted">
        {glasses >= waterGoal ? 'Goal reached' : `${waterGoal - glasses} to go`}
      </p>
    </Card>
  )
}

export function WaterWidget({ date }: { date: DateKey }) {
  const row = useForDate('waterLogs', date)
  if (row === undefined) return <Skeleton className="h-44 w-full" />
  return <WaterCard key={date} date={date} initial={row?.glasses ?? 0} />
}
