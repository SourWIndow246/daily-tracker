import { Repeat } from 'lucide-react'
import * as haptics from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { EmptyState } from '@/ui/EmptyState'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { HabitCheck } from './HabitCheck'
import { HabitIcon } from './HabitIcon'
import { LinkButton } from './LinkButton'
import { StreakBadge } from './StreakBadge'
import { streakUnit } from './habits.logic'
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
      <ul className="mt-2 flex flex-col gap-1.5">
        {rows.map(({ habit, done, streak }) => (
          <li key={habit.id}>
            <button
              type="button"
              aria-pressed={done}
              onClick={() => toggle(habit.id, done)}
              className={cn(
                'flex min-h-14 w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 text-left shadow-1',
                'press transition-[opacity,background-color] duration-200 hover:bg-surface-2',
                done && 'opacity-70',
              )}
            >
              <HabitCheck done={done} color={habit.color} />
              <HabitIcon name={habit.icon} className="size-5 shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1 truncate font-medium">{habit.name}</span>
              <StreakBadge streak={streak} unit={streakUnit(habit)} />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
