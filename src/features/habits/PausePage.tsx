import { todayKey } from '@/core/dates'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { PauseManager } from './PauseManager'
import { addPause, deletePause, resumePause, usePauseRows } from './pauses.data'

/** `/habits/pause`: start, end and delete pauses. */
export function PausePage() {
  const rows = usePauseRows()
  const today = todayKey()
  return (
    <>
      <PageHeader title="Pause" subtitle="Plan a break without losing streaks" />
      {rows ? (
        <PauseManager
          pauses={rows}
          today={today}
          onStart={addPause}
          onResume={(p) => resumePause(p, today)}
          onDelete={deletePause}
        />
      ) : (
        <Skeleton className="h-40 w-full" />
      )}
    </>
  )
}
