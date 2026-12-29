import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { ArrowDown, ArrowUp, Plus, ShieldCheck, Undo2 } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { fromKey, todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { update } from '@/core/repo'
import type { BadHabit, DateKey } from '@/core/types'
import { HabitsTabs } from '@/features/habits/HabitsTabs'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { BadHabitCard } from './BadHabitCard'
import { BadHabitForm } from './BadHabitForm'
import { BadHabitSheet } from './BadHabitSheet'
import {
  addBadHabit,
  moveBadHabit,
  useBadHabitLogs,
  useBadHabits,
  useSetClean,
} from './badHabits.data'
import { loggableDays, logDateFor, statsFor } from './badHabits.logic'

function DayRow({
  date,
  today,
  onPick,
}: {
  date: DateKey
  today: DateKey
  onPick: (d: DateKey) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  // The row scrolls sideways on a phone; start at the right end, where today is.
  useEffect(() => {
    const el = box.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [])
  return (
    <div
      ref={box}
      role="group"
      aria-label="Day to log"
      className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-[var(--tray)] p-1"
    >
      {loggableDays(today).map((d) => {
        const day = fromKey(d)
        const selected = d === date
        return (
          <button
            key={d}
            type="button"
            aria-pressed={selected}
            aria-label={`${format(day, 'EEEE d MMMM')}${d === today ? ', today' : ''}`}
            onClick={() => onPick(d)}
            className={cn(
              'flex min-h-14 min-w-11 flex-1 flex-col items-center justify-center rounded-md px-1 text-xs transition-colors',
              selected
                ? 'bg-[var(--raised)] font-semibold text-ink shadow-1'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            <span aria-hidden="true">{d === today ? 'Today' : format(day, 'EEE')}</span>
            <span aria-hidden="true" className="tabular text-base">
              {day.getDate()}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function BadHabitsPage() {
  const { date: selected, setDate } = useSelectedDate()
  const habits = useBadHabits()
  const logs = useBadHabitLogs()
  const setClean = useSetClean(logs)
  const [target, setTarget] = useState<BadHabit | 'new' | null>(null)
  const [editOrder, setEditOrder] = useState(false)
  const today = todayKey()
  const date = logDateFor(selected, today)

  if (!habits || !logs) {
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
      <PageHeader
        title="Habits"
        subtitle="Things you are trying to stop"
        action={
          habits.length > 0 ? (
            <Button onClick={() => setTarget('new')}>
              <Plus aria-hidden="true" className="size-4" />
              Add bad habit
            </Button>
          ) : undefined
        }
      />
      <HabitsTabs />
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShieldCheck}
            title="Quit something, one clean day at a time"
            description="Add a habit you want to break. Each day you do not do it, tap to log a clean day and watch the streak grow."
            className="pb-4"
          />
          <div className="mx-auto max-w-sm pb-4">
            <BadHabitForm
              submitLabel="Add bad habit"
              suggestions
              onSubmit={async (input) => {
                await addBadHabit(input, habits)
                haptics.success()
              }}
            />
          </div>
        </Card>
      ) : (
        <>
          {active.length > 1 && (
            <div className="mb-3 flex justify-end">
              <Button
                variant={editOrder ? 'primary' : 'secondary'}
                aria-pressed={editOrder}
                onClick={() => setEditOrder((v) => !v)}
              >
                {editOrder ? 'Done' : 'Edit order'}
              </Button>
            </div>
          )}
          {editOrder ? (
            <ul className="flex flex-col gap-2" aria-label="Bad habits order">
              {active.map((h, i) => (
                <li
                  key={h.id}
                  className="shadow-1 flex min-h-14 items-center gap-1 rounded-lg border border-line bg-surface py-1 pr-1 pl-4"
                >
                  <span className="min-w-0 flex-1 font-medium break-words">{h.name}</span>
                  <IconButton
                    icon={ArrowUp}
                    label={`Move ${h.name} up`}
                    disabled={i === 0}
                    onClick={() => void moveBadHabit(active, i, -1)}
                  />
                  <IconButton
                    icon={ArrowDown}
                    label={`Move ${h.name} down`}
                    disabled={i === active.length - 1}
                    onClick={() => void moveBadHabit(active, i, 1)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <>
              <DayRow date={date} today={today} onPick={setDate} />
              <AnimatedList
                className="flex flex-col gap-3"
                items={active}
                getKey={(h) => h.id}
                renderItem={(h) => {
                  const stats = statsFor(h, logs, date, today)
                  return (
                    <BadHabitCard
                      stats={stats}
                      date={date}
                      today={today}
                      onToggle={() => {
                        if (stats.clean) haptics.tap()
                        else haptics.success()
                        void setClean(h.id, date, !stats.clean)
                      }}
                      onEdit={() => setTarget(h)}
                    />
                  )
                }}
              />
            </>
          )}
        </>
      )}

      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-ink-muted">
            {`Archived (${archived.length})`}
          </summary>
          <AnimatedList
            className="mt-2 flex flex-col gap-2"
            itemClassName="flex items-center gap-2 rounded-lg border border-line bg-surface p-2 pl-3"
            items={archived}
            getKey={(h) => h.id}
            renderItem={(h) => (
              <>
                <span className="min-w-0 flex-1 font-medium break-words">{h.name}</span>
                <Button
                  variant="secondary"
                  aria-label={`Restore ${h.name}`}
                  onClick={() => void update('badHabits', h.id, { archived: false })}
                >
                  <Undo2 aria-hidden="true" className="size-4" />
                  Restore
                </Button>
              </>
            )}
          />
        </details>
      )}

      <BadHabitSheet target={target} habits={habits} onClose={() => setTarget(null)} />
    </>
  )
}
