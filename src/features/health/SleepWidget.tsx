import { useState } from 'react'
import { upsertForDate, useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import type { DateKey, SleepLog } from '@/core/types'
import { Card } from '@/ui/Card'
import { Skeleton } from '@/ui/Skeleton'
import { toSleepInput } from './inputs'
import { DEFAULT_BED, DEFAULT_WAKE } from './constants'
import { SaveStatus } from './SaveStatus'
import { SleepFields, type SleepDraft } from './SleepFields'
import { useAutosave } from './useAutosave'

function SleepCard({ date, row }: { date: DateKey; row: SleepLog | null }) {
  const { sleepGoalHours } = useSettings()
  const [draft, setDraft] = useState<SleepDraft>({
    bedTime: row?.bedTime ?? DEFAULT_BED,
    wakeTime: row?.wakeTime ?? DEFAULT_WAKE,
    quality: row?.quality ?? 3,
  })
  const { schedule, status } = useAutosave(async (d: SleepDraft) => {
    await upsertForDate('sleepLogs', date, toSleepInput(date, d))
  })
  return (
    <Card>
      <h2 className="mb-1 text-lg leading-snug">Sleep</h2>
      <p className="mb-3 text-sm text-ink-muted">Last night</p>
      <SleepFields
        value={draft}
        goalHours={sleepGoalHours}
        onChange={(next) => {
          setDraft(next)
          if (next.bedTime && next.wakeTime) schedule(next)
        }}
      />
      <SaveStatus status={status} />
    </Card>
  )
}

export function SleepWidget({ date }: { date: DateKey }) {
  const row = useForDate('sleepLogs', date)
  if (row === undefined) return <Skeleton className="h-56 w-full" />
  return <SleepCard key={date} date={date} row={row} />
}
