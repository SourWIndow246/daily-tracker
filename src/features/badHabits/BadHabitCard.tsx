import { Flame, Pencil } from 'lucide-react'
import type { DateKey } from '@/core/types'
import { HabitCheck } from '@/features/habits/HabitCheck'
import { Card } from '@/ui/Card'
import { IconButton } from '@/ui/IconButton'
import { cn } from '@/ui/cn'
import { StripDots } from './StripDots'
import { dayPhrase, type BadHabitStats } from './badHabits.logic'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

interface Props {
  stats: BadHabitStats
  date: DateKey
  today: DateKey
  onToggle: () => void
  onEdit: () => void
}

/** One bad habit: the big "stayed clean" toggle for the chosen day, streaks and a 30-day strip. */
export function BadHabitCard({ stats, date, today, onToggle, onEdit }: Props) {
  const { habit, clean, streak, best, last30, strip } = stats
  const when = dayPhrase(date, today)
  return (
    <Card>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 pt-2">
          <h2 className="font-display text-lg leading-tight font-medium break-words">
            {habit.name}
          </h2>
          {habit.note && <p className="mt-1 text-sm break-words text-ink-muted">{habit.note}</p>}
        </div>
        <IconButton icon={Pencil} label={`Edit ${habit.name}`} onClick={onEdit} />
      </div>

      <button
        type="button"
        aria-pressed={clean}
        aria-label={`Stayed clean ${when}: ${habit.name}`}
        onClick={onToggle}
        className={cn(
          'press mt-3 flex min-h-14 w-full items-center gap-3 rounded-lg border px-4 py-2 text-left transition-colors',
          clean
            ? 'border-success bg-success/10'
            : 'border-line-strong bg-surface hover:bg-surface-2',
        )}
      >
        <HabitCheck done={clean} color="emerald" />
        <span className="min-w-0">
          <span className="block font-medium">Stayed clean {when}</span>
          <span className="block text-sm text-ink-muted">
            {clean ? 'Logged. Tap to undo.' : 'Tap if you did not do it'}
          </span>
        </span>
      </button>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="min-w-0 rounded-md bg-surface-2 px-1 py-2">
          <dt className="text-xs text-ink-muted">Streak</dt>
          <dd className="tabular flex items-center justify-center gap-1 font-medium">
            {streak > 0 && <Flame aria-hidden="true" className="size-4 text-warning-ink" />}
            {plural(streak, 'day')}
          </dd>
        </div>
        <div className="min-w-0 rounded-md bg-surface-2 px-1 py-2">
          <dt className="text-xs text-ink-muted">Best</dt>
          <dd className="tabular font-medium">{plural(best, 'day')}</dd>
        </div>
        <div className="min-w-0 rounded-md bg-surface-2 px-1 py-2">
          <dt className="text-xs text-ink-muted">Last 30 days</dt>
          <dd className="tabular font-medium">{last30} clean</dd>
        </div>
      </dl>

      <div className="mt-3">
        <StripDots days={strip} />
      </div>
    </Card>
  )
}
