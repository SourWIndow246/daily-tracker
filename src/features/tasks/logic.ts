import { addDays } from '@/core/dates'
import type { DateKey, Task } from '@/core/types'

export type TaskBucket = 'overdue' | 'today' | 'upcoming' | 'someday' | 'done'

export const BUCKET_ORDER: readonly TaskBucket[] = [
  'overdue',
  'today',
  'upcoming',
  'someday',
  'done',
]

/** Where a task sits relative to `today`. Unfinished past tasks carry over as overdue. */
export function bucket(task: Pick<Task, 'dueDate' | 'doneAt'>, today: DateKey): TaskBucket {
  if (task.doneAt !== null) return 'done'
  if (task.dueDate === null) return 'someday'
  if (task.dueDate < today) return 'overdue'
  if (task.dueDate === today) return 'today'
  return 'upcoming'
}

export type DueChoice = 'today' | 'tomorrow' | 'pick' | 'none'

/** Date key for a due choice; `undefined` when "pick" has no date yet. */
export function resolveDue(
  choice: DueChoice,
  picked: string,
  today: DateKey,
): DateKey | null | undefined {
  if (choice === 'none') return null
  if (choice === 'today') return today
  if (choice === 'tomorrow') return addDays(today, 1)
  return picked || undefined
}

/** Priority 3 first, then earliest due date (undated last), then oldest created. */
function compare(a: Task, b: Task): number {
  return (
    b.priority - a.priority ||
    (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99') ||
    a.createdAt - b.createdAt
  )
}

/** `held` keeps a task in the given group whatever its state says. */
export function groupTasks(
  tasks: readonly Task[],
  today: DateKey,
  held?: ReadonlyMap<string, TaskBucket>,
): Record<TaskBucket, Task[]> {
  const out: Record<TaskBucket, Task[]> = {
    overdue: [],
    today: [],
    upcoming: [],
    someday: [],
    done: [],
  }
  for (const t of tasks) out[held?.get(t.id) ?? bucket(t, today)].push(t)
  for (const k of BUCKET_ORDER) {
    out[k].sort(k === 'done' ? (a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0) : compare)
  }
  return out
}

const DAY_MS = 86_400_000

/** Done more than 30 days before `now`. */
export function isClearable(task: Pick<Task, 'doneAt'>, now: number): boolean {
  return task.doneAt !== null && now - task.doneAt > 30 * DAY_MS
}

/** Rightward drag distance (px) that completes a task on its own. */
export const SWIPE_DISTANCE = 96
const SWIPE_FLICK_MIN_DISTANCE = 24
const SWIPE_FLICK_VELOCITY = 500

/** Swipe-to-complete: dragged far enough, or flicked fast after a short drag. */
export function shouldCompleteSwipe(offsetX: number, velocityX: number): boolean {
  return (
    offsetX > SWIPE_DISTANCE ||
    (offsetX > SWIPE_FLICK_MIN_DISTANCE && velocityX > SWIPE_FLICK_VELOCITY)
  )
}
