import { useState } from 'react'
import { Moon } from 'lucide-react'
import { upsertForDate, useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey, SleepLog } from '@/core/types'
import { Button } from '@/ui/Button'
import { Skeleton } from '@/ui/Skeleton'
import { CheckinCard } from './CheckinCard'
import { DEFAULT_BED, DEFAULT_WAKE } from './constants'
import { toSleepInput } from './inputs'
import { SaveStatus } from './SaveStatus'
import { sleepSummary } from './summaries'
import { SleepFields, type SleepDraft } from './SleepFields'
import { useAutosave } from './useAutosave'

function SleepCard({ date, row }: { date: DateKey; row: SleepLog | null }) {
  const { sleepGoalHours } = useSettings()
  const [open, setOpen] = useState(false)
  // Times are only suggestions until the user opens the form; nothing is saved before they act.
  const [draft, setDraft] = useState<SleepDraft>({
    bedTime: row?.bedTime ?? DEFAULT_BED,
    wakeTime: row?.wakeTime ?? DEFAULT_WAKE,
    quality: row?.quality ?? null,
  })
  const { schedule, status } = useAutosave(async (d: SleepDraft) => {
    if (d.quality === null) return
    await upsertForDate('sleepLogs', date, toSleepInput(date, { ...d, quality: d.quality }))
  })
  const saved = row !== null || status === 'saved'
  return (
    <CheckinCard
      icon={Moon}
      label="Sleep"
      summary={row ? sleepSummary(row) : null}
      logLabel="Log last night"
      open={open}
      onOpenChange={setOpen}
      heading="Sleep"
      hint={row ? 'Last night' : 'Last night. These times are a guess until you save.'}
    >
      <SleepFields
        value={draft}
        goalHours={sleepGoalHours}
        confirmed={saved}
        onChange={(next) => {
          setDraft(next)
          if (next.bedTime && next.wakeTime) schedule(next)
        }}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <SaveStatus status={status} />
          {!saved && draft.quality === null && (
            <p className="text-sm text-ink-muted">Pick how it felt to save.</p>
          )}
        </div>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {saved ? 'Done' : 'Cancel'}
        </Button>
      </div>
    </CheckinCard>
  )
}

export function SleepWidget({ date }: { date: DateKey }) {
  const row = useForDate('sleepLogs', date)
  if (row === undefined) return <Skeleton className="h-16 w-full" />
  return <SleepCard key={date} date={date} row={row} />
}
