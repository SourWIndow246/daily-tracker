import { useMemo, useState } from 'react'
import { CloudSun } from 'lucide-react'
import { todayKey } from '@/core/dates'
import { upsertForDate, useForDate, useRows } from '@/core/repo'
import type { DateKey, MoodLog } from '@/core/types'
import { Button } from '@/ui/Button'
import { Skeleton } from '@/ui/Skeleton'
import { CheckinCard } from './CheckinCard'
import { toMoodInput } from './inputs'
import { MoodFields, type MoodDraft } from './MoodFields'
import { SaveStatus } from './SaveStatus'
import { moodSummary } from './summaries'
import { useAutosave } from './useAutosave'
import { useRowDraft } from './useRowDraft'

function MoodCard({ date, row }: { date: DateKey; row: MoodLog | null }) {
  // Unlogged starts open with nothing selected; logged starts as a one-line summary.
  const [open, setOpen] = useState(row === null)
  const { draft, edit, finishEditing } = useRowDraft<MoodLog | null, MoodDraft>(row, (r) => ({
    mood: r?.mood ?? null,
    energy: r?.energy ?? null,
    tags: r?.tags ?? [],
    note: r?.note ?? '',
  }))
  const logs = useRows('moodLogs')
  const knownTags = useMemo(() => [...new Set((logs ?? []).flatMap((l) => l.tags))], [logs])
  const { schedule, status } = useAutosave(async (d: MoodDraft) => {
    if (d.mood === null || d.energy === null) return
    await upsertForDate(
      'moodLogs',
      date,
      toMoodInput(date, { ...d, mood: d.mood, energy: d.energy }),
    )
  })
  const needsEnergy = draft.mood !== null && draft.energy === null
  return (
    <CheckinCard
      icon={CloudSun}
      label="Mood"
      summary={row ? moodSummary(row) : null}
      logLabel="Log mood"
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) finishEditing()
      }}
      heading={date === todayKey() ? 'How are you today?' : 'How were you?'}
    >
      <MoodFields
        compact
        value={draft}
        knownTags={knownTags}
        onChange={(next) => {
          edit(next)
          schedule(next)
        }}
      />
      <div
        className={`flex items-center justify-between gap-3 ${
          needsEnergy || row !== null || status === 'saved' || status === 'error' ? 'mt-3' : ''
        }`}
      >
        <div className="min-w-0">
          {!needsEnergy && <SaveStatus status={status} />}
          {needsEnergy && <p className="text-sm text-ink-muted">Pick your energy to save.</p>}
        </div>
        {(row !== null || status === 'saved') && (
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(false)
              finishEditing()
            }}
          >
            Done
          </Button>
        )}
      </div>
    </CheckinCard>
  )
}

export function MoodWidget({ date }: { date: DateKey }) {
  const row = useForDate('moodLogs', date)
  if (row === undefined) return <Skeleton className="h-48 w-full" />
  return <MoodCard key={date} date={date} row={row} />
}
