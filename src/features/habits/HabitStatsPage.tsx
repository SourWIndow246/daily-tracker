import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Pencil } from 'lucide-react'
import { addDays, todayKey } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Heatmap } from '@/ui/Heatmap'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { Stat } from '@/ui/Stat'
import { LinkButton } from './LinkButton'
import {
  countOnDay,
  countStats,
  formatAverage,
  formatCount,
  isCountHabit,
  progressText,
} from './habits.count'
import { neutralFor, neutralDaysIn } from './habits.rest'
import { usePauses } from './pauses.data'
import { bestStreak, completionRate, currentStreak, streakUnit } from './habits.logic'
import { useHabitLogs, useHabits } from './habits.data'

const WEEKS = 12

export function HabitStatsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { weekStartsOn } = useSettings()
  const habits = useHabits()
  const logs = useHabitLogs()
  const pauses = usePauses()
  const habit = habits?.find((h) => h.id === id)

  const values = useMemo(() => {
    const out: Record<string, number> = {}
    // Count habits shade by how much was logged; the rest are done / not done.
    if (habit && isCountHabit(habit)) {
      for (const l of logs ?? []) {
        if (l.habitId === id)
          out[l.date] = Math.max(out[l.date] ?? 0, countOnDay(habit, [l], l.date))
      }
      return out
    }
    for (const l of logs ?? []) if (l.habitId === id && l.done) out[l.date] = 1
    return out
  }, [logs, id, habit])

  const quiet = useMemo(() => {
    if (!habit || !logs || !pauses) return new Set<string>()
    const to = todayKey()
    return new Set(neutralDaysIn(habit, logs, pauses, addDays(to, -(WEEKS * 7 + 6)), to))
  }, [habit, logs, pauses])

  if (!habits || !logs || !pauses) return <Skeleton className="h-64 w-full" />
  if (!habit) {
    return (
      <EmptyState
        title="Couldn't find that habit"
        action={<LinkButton to="/habits">Back to habits</LinkButton>}
      />
    )
  }

  const today = todayKey()
  const isNeutral = neutralFor(habit, logs, pauses)
  const unit = streakUnit(habit)
  const plural = (n: number) => `${n} ${unit}${n === 1 ? '' : 's'}`
  const rate = (days: number) => {
    const from = addDays(today, -(days - 1))
    const share = completionRate(habit, logs, from, today, weekStartsOn, isNeutral)
    return share === null ? '-' : `${Math.round(share * 100)}%`
  }

  const counting = isCountHabit(habit)
  const cs = counting ? countStats(habit, logs, today, 30, isNeutral) : null
  const withUnit = (n: string) => `${n}${counting && habit.unit ? ` ${habit.unit}` : ''}`

  return (
    <>
      <PageHeader
        title={habit.name}
        subtitle={habit.archived ? 'Archived' : undefined}
        action={
          <Link
            to={`/habits/${habit.id}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface-2 px-4 text-sm font-medium hover:bg-line"
          >
            <Pencil aria-hidden="true" className="size-4" />
            Edit
          </Link>
        }
      />
      <Card className="mb-4">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat
            label="Current streak"
            value={plural(currentStreak(habit, logs, today, weekStartsOn, isNeutral))}
          />
          <Stat
            label="Best streak"
            value={plural(bestStreak(habit, logs, weekStartsOn, isNeutral))}
          />
          <Stat label="Last 30 days" value={rate(30)} />
          <Stat label="12-week rate" value={rate(WEEKS * 7)} />
          {cs && (
            <>
              <Stat
                label="Average per day"
                value={withUnit(formatAverage(cs.average))}
                hint={`Last ${cs.days} ${cs.days === 1 ? 'day' : 'days'}`}
                className="min-w-0 break-words"
              />
              <Stat
                label="Best day"
                value={cs.best ? withUnit(formatCount(cs.best.count)) : 'Nothing yet'}
                {...(cs.best ? { hint: cs.best.date } : {})}
                size="sm"
                className="min-w-0 break-words"
              />
            </>
          )}
        </div>
      </Card>
      <Card>
        <CardHeader title="Last 12 weeks" />
        <Heatmap
          values={values}
          max={counting ? habit.target : 1}
          color={habit.color}
          label={`${habit.name}, last 12 weeks`}
          weeks={WEEKS}
          weekStartsOn={weekStartsOn}
          quiet={quiet}
          describe={(d, v) =>
            counting
              ? `${d}: ${progressText(v, habit.target, habit.unit)}${v >= habit.target ? ', done' : ''}`
              : `${d}: ${v > 0 ? 'done' : quiet.has(d) ? 'rest day' : 'not done'}`
          }
          onSelect={(d) => void navigate(`/?date=${d}`)}
        />
      </Card>
    </>
  )
}
