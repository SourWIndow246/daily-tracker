import { Link } from 'react-router'
import { useState } from 'react'
import { ArrowDown, ArrowUp, CalendarDays, Pencil, Plus, Undo2 } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { update } from '@/core/repo'
import type { CategoryColor } from '@/core/types'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { catBg } from '@/ui/colors'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { CountProgressText } from './CountProgressText'
import { CountRingButton } from './CountRingButton'
import { HabitActionsSheet } from './HabitActionsSheet'
import { HabitCheck } from './HabitCheck'
import { HabitIcon } from './HabitIcon'
import { HabitsTabs } from './HabitsTabs'
import { LinkButton } from './LinkButton'
import { StreakBadge } from './StreakBadge'
import { moveHabit, useSetHabitDone } from './habits.data'
import { useHabitBoard, type BoardHabit } from './habits.due'
import { isCountHabit } from './habits.count'
import { weekProgressText } from './habits.logic'
import { useHabitCount } from './useHabitCount'

const NEW_WEEKLY = { from: '/habits/weekly', kind: 'weekly' } as const

/** One dot per required completion this week, filled as they are done. */
function TargetDots({
  count,
  target,
  color,
}: {
  count: number
  target: number
  color: CategoryColor
}) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1">
      {Array.from({ length: target }, (_, i) => (
        <span
          key={i}
          className={cn('size-2.5 rounded-full', i < count ? catBg[color] : 'bg-line')}
        />
      ))}
    </span>
  )
}

interface WeeklyRowProps {
  row: BoardHabit
  onToggle: () => void
  onMenu: () => void
  editOrder: boolean
  index: number
  count: number
  onMove: (dir: -1 | 1) => void
}

function WeeklyRow({ row, onToggle, onMenu, editOrder, index, count, onMove }: WeeklyRowProps) {
  const { habit, done, streak, progress } = row
  const counting = isCountHabit(habit)
  return (
    <div
      className={cn(
        'shadow-1 flex items-center gap-1 rounded-lg border border-line bg-surface pr-1 transition-opacity duration-200',
        progress.met && !done && !editOrder && 'opacity-80',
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
          <span className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
            <TargetDots count={progress.count} target={progress.target} color={habit.color} />
            <span className="tabular">
              {progress.met ? 'Done for the week' : weekProgressText(progress)}
            </span>
          </span>
        </span>
        <StreakBadge streak={streak} unit="week" habitId={habit.id} />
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
          state={{ from: '/habits/weekly' }}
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

/** Habits that need doing a few times a week rather than every day. */
export function WeeklyHabitsPage() {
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

  const rows = board.active.filter((r) => r.habit.schedule.kind === 'weekly')
  const archived = board.archived.filter((h) => h.schedule.kind === 'weekly')
  const metCount = rows.filter((r) => r.progress.met).length

  const menuRow = menuId ? rows.find((r) => r.habit.id === menuId) : undefined
  const toggle = (r: BoardHabit) => {
    if (isCountHabit(r.habit)) {
      counts.tap(r.habit, r.count)
      return
    }
    if (!r.done && r.progress.count + 1 === r.progress.target) haptics.success()
    else haptics.tap()
    void setDone(r.habit.id, date, !r.done)
  }

  return (
    <>
      <PageHeader
        title="Habits"
        subtitle="Your weekly habits"
        action={
          <LinkButton to="/habits/new" state={NEW_WEEKLY}>
            <Plus aria-hidden="true" className="size-4" />
            Add weekly habit
          </LinkButton>
        }
      />
      <HabitsTabs />
      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No weekly habits yet"
            description="For things you do once or twice a week, like a long run or a call home."
            action={
              <LinkButton to="/habits/new" state={NEW_WEEKLY}>
                Add a weekly habit
              </LinkButton>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <p aria-live="polite" className="tabular text-sm font-medium">
              {`${metCount} of ${rows.length} done this week`}
            </p>
            {rows.length > 1 && (
              <Button
                variant={editOrder ? 'primary' : 'secondary'}
                aria-pressed={editOrder}
                onClick={() => setEditOrder((v) => !v)}
              >
                {editOrder ? 'Done' : 'Edit order'}
              </Button>
            )}
          </div>
          <AnimatedList
            className="flex flex-col gap-2"
            items={rows}
            getKey={(r) => r.habit.id}
            renderItem={(r) => (
              <WeeklyRow
                row={r}
                onToggle={() => toggle(r)}
                onMenu={() => setMenuId(r.habit.id)}
                editOrder={editOrder}
                index={rows.indexOf(r)}
                count={rows.length}
                onMove={(dir) =>
                  void moveHabit(
                    rows.map((x) => x.habit),
                    rows.indexOf(r),
                    dir,
                  )
                }
              />
            )}
          />
        </>
      )}

      <HabitActionsSheet
        habit={menuRow && isCountHabit(menuRow.habit) ? menuRow.habit : null}
        done={false}
        isToday={date === todayKey()}
        from="/habits/weekly"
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
                  className="min-w-0 flex-1 font-medium break-words"
                >
                  {h.name}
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
