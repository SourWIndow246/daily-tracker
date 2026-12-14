import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Pencil, Plus, Repeat, Undo2 } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { update } from '@/core/repo'
import type { Habit } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { catBg } from '@/ui/colors'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { ProgressBar } from '@/ui/ProgressBar'
import { Skeleton } from '@/ui/Skeleton'
import { CountProgressText } from './CountProgressText'
import { CountRingButton } from './CountRingButton'
import { HabitActionsSheet } from './HabitActionsSheet'
import { HabitCheck } from './HabitCheck'
import { HabitIcon } from './HabitIcon'
import { HabitsTabs } from './HabitsTabs'
import { LinkButton } from './LinkButton'
import { StreakBadge } from './StreakBadge'
import { WeekStrip } from './WeekStrip'
import { moveHabit, useSetHabitDone } from './habits.data'
import { useHabitBoard, type BoardHabit } from './habits.due'
import { isCountHabit } from './habits.count'
import { streakUnit } from './habits.logic'
import { useHabitCount } from './useHabitCount'

const scheduleText = (h: Habit): string =>
  h.schedule.kind === 'daily' ? 'Every day' : `${h.schedule.timesPerWeek} times a week`

function ArchivedTile({ habit }: { habit: Habit }) {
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
        <span className="block font-medium break-words">{habit.name}</span>
        <span className="block text-sm text-ink-muted">{scheduleText(habit)}</span>
      </span>
    </>
  )
}

interface RowProps {
  row: BoardHabit
  editOrder: boolean
  index: number
  count: number
  onToggle: () => void
  /** Opens the amount sheet (count habits only). */
  onMenu: () => void
  onMove: (dir: -1 | 1) => void
}

function HabitRow({ row, editOrder, index, count, onToggle, onMenu, onMove }: RowProps) {
  const { habit, done, streak, week } = row
  const counting = isCountHabit(habit)
  return (
    <div
      className={cn(
        'shadow-1 flex items-center gap-1 rounded-lg border border-line bg-surface pr-1 transition-opacity duration-200',
        done && !editOrder && 'opacity-80',
      )}
    >
      {!editOrder && counting && (
        <CountRingButton
          name={habit.name}
          count={row.count}
          target={habit.target}
          unit={habit.unit}
          color={habit.color}
          onAdd={onToggle}
          onMenu={onMenu}
        />
      )}
      {!editOrder && !counting && (
        <button
          type="button"
          aria-pressed={done}
          aria-label={`${habit.name}, mark ${done ? 'not done' : 'done'} today`}
          onClick={onToggle}
          className="press flex min-h-14 shrink-0 items-center pl-3 pr-2"
        >
          <HabitCheck done={done} color={habit.color} />
        </button>
      )}
      <Link
        to={`/habits/${habit.id}/stats`}
        className={cn('flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2', editOrder && 'pl-3')}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <HabitIcon name={habit.icon} className="size-4 shrink-0 text-ink-muted" />
            <span className="min-w-0 font-medium break-words">{habit.name}</span>
          </span>
          {counting && (
            <CountProgressText
              count={row.count}
              target={habit.target}
              unit={habit.unit}
              className="tabular mt-0.5 block text-sm font-medium break-words"
            />
          )}
          <span className="mt-1 flex items-center gap-3 text-sm text-ink-muted">
            <WeekStrip days={week} color={habit.color} />
          </span>
        </span>
        <StreakBadge streak={streak} unit={streakUnit(habit)} habitId={habit.id} />
      </Link>
      {editOrder ? (
        <>
          <IconButton
            icon={ArrowUp}
            label={`Move ${habit.name} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          />
          <IconButton
            icon={ArrowDown}
            label={`Move ${habit.name} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          />
        </>
      ) : (
        <Link
          to={`/habits/${habit.id}`}
          aria-label={`Edit ${habit.name}`}
          title={`Edit ${habit.name}`}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 hover:text-ink"
        >
          <Pencil aria-hidden="true" className="size-5" />
        </Link>
      )}
    </div>
  )
}

export function HabitsPage() {
  const { date } = useSelectedDate()
  const board = useHabitBoard(date)
  const setDone = useSetHabitDone(board?.logs)
  const [editOrder, setEditOrder] = useState(false)
  const [menuId, setMenuId] = useState<string | null>(null)
  const counts = useHabitCount(date)

  if (!board) {
    return (
      <>
        <PageHeader title="Habits" />
        <Skeleton className="h-40 w-full" />
      </>
    )
  }

  const active = board.active.filter((r) => r.habit.schedule.kind === 'daily')
  const archived = board.archived.filter((h) => h.schedule.kind === 'daily')
  const dueRows = active.filter((r) => r.due)
  const doneCount = dueRows.filter((r) => r.done).length
  const habitsOnly = active.map((r) => r.habit)

  const menuRow = menuId ? active.find((r) => r.habit.id === menuId) : undefined
  const toggle = (r: BoardHabit) => {
    if (isCountHabit(r.habit)) {
      counts.tap(r.habit, r.count)
      return
    }
    if (!r.done && r.due && doneCount + 1 === dueRows.length) haptics.success()
    else haptics.tap()
    void setDone(r.habit.id, date, !r.done)
  }

  return (
    <>
      <PageHeader
        title="Habits"
        subtitle="Your daily habits"
        action={
          <div className="flex flex-wrap gap-2">
            <LinkButton to="/habits/pause" variant="secondary">
              Pause
            </LinkButton>
            <LinkButton to="/habits/new" state={{ from: '/habits' }}>
              <Plus aria-hidden="true" className="size-4" />
              Add habit
            </LinkButton>
          </div>
        }
      />
      <HabitsTabs />
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={Repeat}
            title="No daily habits yet"
            description="Pick one small thing you want to do every day. You can tick it off from Today."
            action={<LinkButton to="/habits/new">Add a habit</LinkButton>}
          />
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <p aria-live="polite" className="tabular text-sm font-medium">
                {dueRows.length === 0
                  ? 'Nothing due today'
                  : `${doneCount} of ${dueRows.length} done today`}
              </p>
              {active.length > 1 && (
                <Button
                  variant={editOrder ? 'primary' : 'secondary'}
                  aria-pressed={editOrder}
                  onClick={() => setEditOrder((v) => !v)}
                >
                  {editOrder ? 'Done' : 'Edit order'}
                </Button>
              )}
            </div>
            {dueRows.length > 0 && (
              <ProgressBar value={doneCount} max={dueRows.length} label="Habits done today" />
            )}
          </div>
          <AnimatedList
            className="flex flex-col gap-2"
            items={active}
            getKey={(r) => r.habit.id}
            renderItem={(r) => (
              <HabitRow
                row={r}
                editOrder={editOrder}
                index={active.indexOf(r)}
                count={active.length}
                onToggle={() => toggle(r)}
                onMenu={() => setMenuId(r.habit.id)}
                onMove={(dir) => void moveHabit(habitsOnly, active.indexOf(r), dir)}
              />
            )}
          />
        </>
      )}

      <HabitActionsSheet
        habit={menuRow && isCountHabit(menuRow.habit) ? menuRow.habit : null}
        done={false}
        isToday={date === todayKey()}
        from="/habits"
        onUndo={(h) => {
          if (menuRow && isCountHabit(h)) counts.set(h, menuRow.count, 0)
        }}
        {...(menuRow && isCountHabit(menuRow.habit)
          ? {
              count: {
                value: menuRow.count,
                target: menuRow.habit.target,
                unit: menuRow.habit.unit,
                color: menuRow.habit.color,
                onChange: (n: number) => {
                  if (isCountHabit(menuRow.habit)) counts.set(menuRow.habit, menuRow.count, n)
                },
                onAdd: (d: number) => {
                  if (isCountHabit(menuRow.habit)) counts.add(menuRow.habit, menuRow.count, d)
                },
              },
            }
          : {})}
        onClose={() => setMenuId(null)}
      />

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
                  <ArchivedTile habit={h} />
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
