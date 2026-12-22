import { useState } from 'react'
import { Moon } from 'lucide-react'
import { upsertForDate, useForDate, useRowsInRange } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey, Nap, SleepLog } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { SummaryRow } from '@/ui/SummaryRow'
import { DEFAULT_BED, DEFAULT_WAKE } from './constants'
import { toSleepInput } from './inputs'
import { NapSection } from './NapSection'
import { fmtMinutes, withNaps } from './naps.logic'
import { SaveStatus } from './SaveStatus'
import { sleepSummary } from './summaries'
import { SleepFields, type SleepDraft } from './SleepFields'
import { useAutosave } from './useAutosave'
import { useRowDraft } from './useRowDraft'

function SleepCard({
  date,
  row,
  naps,
}: {
  date: DateKey
  row: SleepLog | null
  naps: readonly Nap[]
}) {
  const { sleepGoalHours } = useSettings()
  const [open, setOpen] = useState(false)
  // Times are only suggestions until the user opens the form; nothing is saved before they act.
  const { draft, edit, finishEditing } = useRowDraft<SleepLog | null, SleepDraft>(row, (r) => ({
    bedTime: r?.bedTime ?? DEFAULT_BED,
    wakeTime: r?.wakeTime ?? DEFAULT_WAKE,
    quality: r?.quality ?? null,
  }))
  const { schedule, status } = useAutosave(async (d: SleepDraft) => {
    if (d.quality === null) return
    await upsertForDate('sleepLogs', date, toSleepInput(date, { ...d, quality: d.quality }))
  })
  const saved = row !== null || status === 'saved'
  const napMinutes = naps.reduce((sum, n) => sum + n.minutes, 0)
  const napText = `${fmtMinutes(napMinutes)} ${naps.length === 1 ? 'nap' : 'naps'}`
  const total = row && (withNaps([row], naps)[0] ?? row)
  return (
    <Card compact>
      <SummaryRow
        icon={Moon}
        label="Sleep"
        value={
          total ? sleepSummary(total) : napMinutes > 0 ? 'Night not logged yet' : 'Not logged yet'
        }
        sub={
          napMinutes === 0
            ? undefined
            : row
              ? `${fmtMinutes(Math.round(row.hours * 60))} at night + ${napText}`
              : napText
        }
        action={
          row === null ? (
            <Button variant="secondary" aria-label="Log sleep" onClick={() => setOpen(true)}>
              Log
            </Button>
          ) : (
            <Button variant="ghost" aria-label="Edit sleep" onClick={() => setOpen(true)}>
              Edit
            </Button>
          )
        }
      />
      <Sheet
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) finishEditing()
        }}
        title="Sleep"
        description={row ? 'Last night' : 'Last night. These times are a guess until you save.'}
      >
        <SleepFields
          value={draft}
          goalHours={sleepGoalHours}
          confirmed={saved}
          napMinutes={napMinutes}
          onChange={(next) => {
            edit(next)
            if (next.bedTime && next.wakeTime) schedule(next)
          }}
        />
        <div className="mt-4">
          <NapSection date={date} naps={naps} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <SaveStatus status={status} />
            {!saved && draft.quality === null && (
              <p className="text-sm text-ink-muted">Pick how it felt to save.</p>
            )}
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(false)
              finishEditing()
            }}
          >
            {saved || naps.length > 0 ? 'Done' : 'Cancel'}
          </Button>
        </div>
      </Sheet>
    </Card>
  )
}

export function SleepWidget({ date }: { date: DateKey }) {
  const row = useForDate('sleepLogs', date)
  const naps = useRowsInRange('naps', date, date)
  if (row === undefined || naps === undefined) return <Skeleton className="h-16 w-full" />
  return <SleepCard key={date} date={date} row={row} naps={naps} />
}
