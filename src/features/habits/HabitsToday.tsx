import { Repeat } from 'lucide-react'
import * as haptics from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { HabitTile } from './HabitTile'
import { LinkButton } from './LinkButton'
import { useSetHabitDone } from './habits.data'
import { useDueHabits } from './habits.due'

export function HabitsToday({ date }: { date: DateKey }) {
  const data = useDueHabits(date)
  const setDone = useSetHabitDone(data?.logs)

  if (!data) return <Skeleton className="h-32 w-full" />

  const { due: rows, habits } = data
  if (rows.length === 0) {
    const noneActive = habits.every((h) => h.archived)
    return (
      <Card>
        <SectionHeader title="Habits" to="/habits" />
        <EmptyState
          icon={Repeat}
          title={noneActive ? 'No habits yet' : 'Nothing due'}
          description={
            noneActive
              ? 'Pick one small thing you want to do every day.'
              : 'Everything for this day is already done.'
          }
          action={
            noneActive ? (
              <LinkButton to="/habits/new" state={{ from: '/' }}>
                Add a habit
              </LinkButton>
            ) : (
              <LinkButton to="/habits" variant="secondary">
                See all habits
              </LinkButton>
            )
          }
        />
      </Card>
    )
  }

  const doneCount = rows.filter((r) => r.done).length
  const toggle = (habitId: string, done: boolean) => {
    if (!done && doneCount + 1 === rows.length) haptics.success()
    else haptics.tap()
    void setDone(habitId, date, !done)
  }

  return (
    <Card>
      <SectionHeader
        title="Habits"
        to="/habits"
        subtitle={
          <span
            aria-live="polite"
            className="tabular"
          >{`${doneCount} of ${rows.length} done`}</span>
        }
      />
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
        {rows.map(({ habit, done, streak }) => (
          <li key={habit.id} className="flex min-w-0">
            <HabitTile
              habit={habit}
              done={done}
              streak={streak}
              onToggle={() => toggle(habit.id, done)}
            />
          </li>
        ))}
      </ul>
    </Card>
  )
}
