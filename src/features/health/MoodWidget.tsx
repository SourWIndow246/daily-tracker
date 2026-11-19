import { useMemo, useState } from 'react'
import { upsertForDate, useForDate, useRows } from '@/core/repo'
import type { DateKey, MoodLog } from '@/core/types'
import { toMoodInput } from './inputs'
import { Card } from '@/ui/Card'
import { Skeleton } from '@/ui/Skeleton'
import { MoodFields, type MoodDraft } from './MoodFields'
import { SaveStatus } from './SaveStatus'
import { useAutosave } from './useAutosave'

function MoodCard({ date, row }: { date: DateKey; row: MoodLog | null }) {
  const [draft, setDraft] = useState<MoodDraft>({
    mood: row?.mood ?? null,
    energy: row?.energy ?? 3,
    tags: row?.tags ?? [],
    note: row?.note ?? '',
  })
  const logs = useRows('moodLogs')
  const knownTags = useMemo(() => [...new Set((logs ?? []).flatMap((l) => l.tags))], [logs])
  const { schedule, status } = useAutosave(async (d: MoodDraft) => {
    if (d.mood === null) return
    await upsertForDate('moodLogs', date, toMoodInput(date, { ...d, mood: d.mood }))
  })
  return (
    <Card>
      <h2 className="mb-1 text-lg leading-snug">Mood</h2>
      <p className="mb-3 text-sm text-ink-muted">How are you today?</p>
      <MoodFields
        value={draft}
        knownTags={knownTags}
        onChange={(next) => {
          setDraft(next)
          schedule(next)
        }}
      />
      <SaveStatus status={status} />
    </Card>
  )
}

export function MoodWidget({ date }: { date: DateKey }) {
  const row = useForDate('moodLogs', date)
  if (row === undefined) return <Skeleton className="h-64 w-full" />
  return <MoodCard key={date} date={date} row={row} />
}
