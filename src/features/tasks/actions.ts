import * as haptics from '@/core/haptics'
import { todayKey } from '@/core/dates'
import { update } from '@/core/repo'
import type { Task } from '@/core/types'

/** Complete or reopen a task, with a haptic tap (a success buzz when finishing it). */
export function toggleTask(t: Task): Promise<void> {
  if (t.doneAt === null) haptics.success()
  else haptics.tap()
  return update('tasks', t.id, { doneAt: t.doneAt === null ? Date.now() : null })
}

/** Late tasks become due today. Returns a way back to the dates they had. */
export async function moveToToday(late: readonly Task[]): Promise<() => Promise<void>> {
  const dueDate = todayKey()
  await Promise.all(late.map((t) => update('tasks', t.id, { dueDate })))
  return async () => {
    await Promise.all(late.map((t) => update('tasks', t.id, { dueDate: t.dueDate })))
  }
}
