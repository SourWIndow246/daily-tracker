import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown, Repeat } from 'lucide-react'
import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { setSettings, useSettingsStatus } from '@/core/settings'
import type { DateKey, Habit } from '@/core/types'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, EASE_IN, EASE_OUT } from '@/ui/motionTokens'
import { HabitActionsSheet } from './HabitActionsSheet'
import { HabitTile } from './HabitTile'
import { LinkButton } from './LinkButton'
import { useSetHabitDone } from './habits.data'
import { useDueHabits, type DueHabit } from './habits.due'

/** How many tiles show while the section is collapsed. */
export const COLLAPSED_COUNT = 2

const gridClass = 'grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2'

export function HabitsToday({ date }: { date: DateKey }) {
  const data = useDueHabits(date)
  const setDone = useSetHabitDone(data?.logs)
  const { settings, ready } = useSettingsStatus()
  const reduce = useReducedMotion()
  const moreId = useId()
  const [menuHabit, setMenuHabit] = useState<Habit | null>(null)

  if (!data || !ready) return <Skeleton className="h-32 w-full" />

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

  const collapsed = settings.habitsCollapsed
  const canCollapse = rows.length > COLLAPSED_COUNT
  const doneCount = rows.filter((r) => r.done).length
  const toggle = (habitId: string, done: boolean) => {
    if (!done && doneCount + 1 === rows.length) haptics.success()
    else haptics.tap()
    void setDone(habitId, date, !done)
  }
  const closeMenu = () => {
    const id = menuHabit?.id
    setMenuHabit(null)
    // Radix restores focus to whatever had it; make sure it is the tile that opened the menu.
    if (id) {
      setTimeout(() => document.querySelector<HTMLElement>(`[data-habit-id="${id}"]`)?.focus(), 0)
    }
  }

  const tile = ({ habit, done, streak }: DueHabit) => (
    <li key={habit.id} className="relative flex min-w-0">
      <HabitTile
        habit={habit}
        done={done}
        streak={streak}
        onToggle={() => toggle(habit.id, done)}
        onMenu={() => setMenuHabit(habit)}
      />
      {/* Keyboard and screen-reader route to the same menu; visible only while focused. */}
      <button
        type="button"
        aria-describedby={`habit-name-${habit.id}`}
        onClick={() => setMenuHabit(habit)}
        className="sr-only focus:not-sr-only focus:absolute focus:right-1 focus:bottom-1 focus:z-10 focus:min-h-11 focus:min-w-11 focus:rounded-md focus:border focus:border-line focus:bg-surface-2 focus:px-2 focus:text-xs focus:font-medium"
      >
        More actions
      </button>
    </li>
  )

  const head = canCollapse ? rows.slice(0, COLLAPSED_COUNT) : rows
  const extra = canCollapse ? rows.slice(COLLAPSED_COUNT) : []
  const instant = reduce === true

  return (
    <Card>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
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
        </div>
        {canCollapse && (
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-label={collapsed ? `Show all ${rows.length} habits` : 'Show fewer'}
            aria-controls={moreId}
            onClick={() => {
              haptics.tap()
              void setSettings({ habitsCollapsed: !collapsed })
            }}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <span>{collapsed ? `Show all ${rows.length}` : 'Show fewer'}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'size-4 transition-transform duration-200 motion-reduce:transition-none',
                !collapsed && 'rotate-180',
              )}
            />
          </button>
        )}
      </div>
      <ul className={cn(gridClass, 'mt-3')}>{head.map(tile)}</ul>
      {canCollapse &&
        (CAN_ANIMATE ? (
          <AnimatePresence initial={false}>
            {!collapsed && (
              <motion.div
                key="more"
                id={moreId}
                className="overflow-hidden"
                initial={{ height: 0, opacity: 0 }}
                animate={{
                  height: 'auto',
                  opacity: 1,
                  transition: { duration: instant ? 0 : 0.22, ease: EASE_OUT },
                }}
                exit={{
                  height: 0,
                  opacity: 0,
                  transition: { duration: instant ? 0 : 0.15, ease: EASE_IN },
                }}
              >
                <ul className={cn(gridClass, 'p-0.5 pt-2')}>{extra.map(tile)}</ul>
              </motion.div>
            )}
          </AnimatePresence>
        ) : (
          !collapsed && (
            <div id={moreId}>
              <ul className={cn(gridClass, 'pt-2')}>{extra.map(tile)}</ul>
            </div>
          )
        ))}
      <HabitActionsSheet
        habit={menuHabit}
        done={menuHabit ? rows.some((r) => r.habit.id === menuHabit.id && r.done) : false}
        isToday={date === todayKey()}
        onUndo={(h) => {
          haptics.tap()
          void setDone(h.id, date, false)
        }}
        onClose={closeMenu}
      />
    </Card>
  )
}
