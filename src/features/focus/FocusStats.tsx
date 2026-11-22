import { formatMinutes } from './focus.stats'

/** "Focused today: 50 min · this week: 3 h 20 min". Nothing until something has been focused. */
export function FocusStatsLine({ today, week }: { today: number; week: number }) {
  if (week <= 0 && today <= 0) return null
  return (
    <p data-testid="focus-stats" className="mb-4 text-sm text-ink-muted">
      Focused today: <span className="tabular text-ink">{formatMinutes(today)}</span> · this week:{' '}
      <span className="tabular text-ink">{formatMinutes(week)}</span>
    </p>
  )
}

/** Total time focused on one task, for the task row. Nothing when there is none. */
export function TaskFocusTime({ minutes }: { minutes: number }) {
  if (minutes <= 0) return null
  return <span>{`Focused ${formatMinutes(minutes)}`}</span>
}
