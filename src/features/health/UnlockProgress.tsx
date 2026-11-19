import { ProgressBar } from '@/ui/ProgressBar'
import { MIN_TREND_DAYS } from './constants'

/** Stands in for a chart that would say nothing yet: how far along the user is, not a blank. */
export function UnlockProgress({ count, what }: { count: number; what: string }) {
  const needed = MIN_TREND_DAYS
  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface-2 p-4">
      <p className="font-medium">Not enough data yet</p>
      <p className="text-sm text-ink-muted">
        Log {needed} days to unlock {what}.
      </p>
      <ProgressBar
        value={Math.min(count, needed)}
        max={needed}
        label={`Days logged toward ${what}`}
      />
      <p className="tabular text-sm text-ink-muted">
        {Math.min(count, needed)} of {needed} days
      </p>
    </div>
  )
}
