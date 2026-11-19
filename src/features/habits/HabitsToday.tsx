import { Link } from 'react-router'
import { Repeat } from 'lucide-react'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { Chip } from '@/ui/Chip'
import { EmptyState } from '@/ui/EmptyState'
import { Skeleton } from '@/ui/Skeleton'
import { LinkButton } from './LinkButton'
import { streakUnit } from './habits.logic'
import { useSetHabitDone } from './habits.data'
import { useDueHabits } from './habits.due'
import { HabitIcon } from './HabitIcon'

function buzz() {
  if ('vibrate' in navigator) navigator.vibrate(10)
}

export function HabitsToday({ date }: { date: DateKey }) {
  const data = useDueHabits(date)
  const setDone = useSetHabitDone(data?.logs)

  if (!data) return <Skeleton className="h-32 w-full" />

  const { due: rows, habits } = data
  if (rows.length === 0) {
    const noneActive = habits.every((h) => h.archived)
    return (
      <Card>
        <CardHeader title="Habits" />
        <EmptyState
          icon={Repeat}
          title={noneActive ? 'No habits yet' : 'Nothing due'}
          description={
            noneActive
              ? 'Start with one small thing you want to do every day.'
              : 'Everything for this day is already done.'
          }
          action={
            noneActive ? (
              <LinkButton to="/habits/new">Add a habit</LinkButton>
            ) : (
              <Link to="/habits" className="text-sm underline">
                Manage habits
              </Link>
            )
          }
        />
      </Card>
    )
  }

  const doneCount = rows.filter((r) => r.done).length
  return (
    <Card>
      <CardHeader
        title="Habits"
        action={
          <p aria-live="polite" className="tabular text-sm text-ink-muted">
            {`${doneCount} of ${rows.length} done`}
          </p>
        }
      />
      <ul className="flex flex-wrap gap-2">
        {rows.map(({ habit, done, streak }) => {
          const unit = streakUnit(habit)
          return (
            <li key={habit.id}>
              <Chip
                selected={done}
                color={habit.color}
                className="motion-safe:active:scale-95"
                onClick={() => {
                  if (!done) buzz()
                  void setDone(habit.id, date, !done)
                }}
              >
                <HabitIcon name={habit.icon} className="size-4" />
                <span>{habit.name}</span>
                {streak > 0 && (
                  <>
                    <span aria-hidden="true" className="tabular text-xs text-ink-muted">
                      {streak}
                      {unit === 'day' ? 'd' : 'w'}
                    </span>
                    <span className="sr-only">{`${streak} ${unit} streak`}</span>
                  </>
                )}
              </Chip>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
