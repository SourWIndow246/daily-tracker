import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Scale } from 'lucide-react'
import { addDays } from '@/core/dates'
import { useRows } from '@/core/repo'
import { useSettingsStatus } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { SummaryRow } from '@/ui/SummaryRow'
import { WeightQuickAdd } from './WeightQuickAdd'
import { formatDelta, formatWeight } from './units'
import { changeOver, dailyWeights } from './weight.logic'

/** "today", "yesterday", "3 days ago" for a logged day relative to the viewed day. */
function ago(logged: DateKey, date: DateKey): string {
  if (logged === date) return 'Today'
  if (logged === addDays(date, -1)) return 'Yesterday'
  let n = 0
  for (let k = logged; k < date && n < 3650; n++) k = addDays(k, 1)
  return `${n} days ago`
}

/** Today row: latest weight and how long ago; the log form lives in a sheet. */
export function WeightWidget({ date }: { date: DateKey }) {
  const rows = useRows('weightLogs')
  const {
    settings: { weightUnit },
    ready,
  } = useSettingsStatus()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const daily = useMemo(() => dailyWeights(rows ?? []), [rows])
  if (rows === undefined || !ready) return <Skeleton className="h-16 w-full" />

  const change = changeOver(daily, date)
  const latest = change?.current ?? [...daily].reverse().find((d) => d.date <= date)
  const delta = change ? `${formatDelta(change.deltaKg, weightUnit)} vs 7 days ago` : null
  const sub = latest ? [ago(latest.date, date), delta].filter(Boolean).join(' · ') : undefined

  return (
    <Card compact>
      <SummaryRow
        onClick={() => void navigate('/weight')}
        icon={Scale}
        label="Weight"
        value={latest ? formatWeight(latest.kg, weightUnit) : 'Not logged yet'}
        {...(sub ? { sub } : {})}
        action={
          <Button variant="secondary" aria-label="Log weight" onClick={() => setOpen(true)}>
            Log
          </Button>
        }
      />
      <Sheet open={open} onOpenChange={setOpen} title="Log weight">
        <WeightQuickAdd date={date} onDone={() => setOpen(false)} />
      </Sheet>
    </Card>
  )
}
