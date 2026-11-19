import { Link } from 'react-router'
import { ArrowDown, ArrowUp, BarChart3, Repeat, Undo2 } from 'lucide-react'
import type { Habit } from '@/core/types'
import { update } from '@/core/repo'
import { catBg } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { Skeleton } from '@/ui/Skeleton'
import { LinkButton } from './LinkButton'
import { moveHabit, useHabits } from './habits.data'
import { HabitIcon } from './HabitIcon'

const scheduleText = (h: Habit): string =>
  h.schedule.kind === 'daily' ? 'Every day' : `${h.schedule.timesPerWeek} times a week`

function HabitTile({ habit }: { habit: Habit }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-md text-accent-ink',
          catBg[habit.color],
        )}
      >
        <HabitIcon name={habit.icon} className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{habit.name}</span>
        <span className="block text-sm text-ink-muted">{scheduleText(habit)}</span>
      </span>
    </>
  )
}

export function HabitsPage() {
  const habits = useHabits()

  const action = <LinkButton to="/habits/new">New habit</LinkButton>

  if (!habits) {
    return (
      <>
        <PageHeader title="Habits" />
        <Skeleton className="h-40 w-full" />
      </>
    )
  }

  const active = habits.filter((h) => !h.archived)
  const archived = habits.filter((h) => h.archived)

  return (
    <>
      <PageHeader title="Habits" subtitle="Small things, done often." action={action} />
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={Repeat}
            title="No habits yet"
            description="Pick one small thing you want to do regularly. You can tick it off from Today."
            action={<LinkButton to="/habits/new">Add a habit</LinkButton>}
          />
        </Card>
      ) : (
        <Stagger as="ul" className="flex flex-col gap-2">
          {active.map((h, i) => (
            <StaggerItem
              as="li"
              key={h.id}
              className="shadow-1 flex items-center gap-1 rounded-lg border border-line bg-surface pr-1"
            >
              <Link
                to={`/habits/${h.id}`}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 p-2"
              >
                <HabitTile habit={h} />
              </Link>
              <Link
                to={`/habits/${h.id}/stats`}
                aria-label={`Stats for ${h.name}`}
                title={`Stats for ${h.name}`}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                <BarChart3 aria-hidden="true" className="size-5" />
              </Link>
              <IconButton
                icon={ArrowUp}
                label={`Move ${h.name} up`}
                disabled={i === 0}
                onClick={() => void moveHabit(active, i, -1)}
              />
              <IconButton
                icon={ArrowDown}
                label={`Move ${h.name} down`}
                disabled={i === active.length - 1}
                onClick={() => void moveHabit(active, i, 1)}
              />
            </StaggerItem>
          ))}
        </Stagger>
      )}

      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-ink-muted">
            {`Archived (${archived.length})`}
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {archived.map((h) => (
              <li
                key={h.id}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface p-2"
              >
                <Link
                  to={`/habits/${h.id}/stats`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <HabitTile habit={h} />
                </Link>
                <Button
                  variant="secondary"
                  aria-label={`Restore ${h.name}`}
                  onClick={() => void update('habits', h.id, { archived: false })}
                >
                  <Undo2 aria-hidden="true" className="size-4" />
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
