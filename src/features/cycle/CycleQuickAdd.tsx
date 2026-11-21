import type { DateKey } from '@/core/types'
import { Skeleton } from '@/ui/Skeleton'
import { LogDayForm } from './LogDayForm'
import { useCycle } from './cycle.data'

/** Quick-add form: flow, symptoms and a note for the selected day (edits the day if already logged). */
export function CycleQuickAdd({ date, onDone }: { date: DateKey; onDone: () => void }) {
  const { rows, byDate } = useCycle()
  if (rows === undefined) return <Skeleton className="h-24 w-full" />
  const existing = byDate.get(date)
  return <LogDayForm key={existing?.id ?? 'new'} date={date} existing={existing} onDone={onDone} />
}
