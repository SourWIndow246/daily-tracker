import * as haptics from '@/core/haptics'
import { update } from '@/core/repo'
import type { Task } from '@/core/types'

/** Complete or reopen a task, with a haptic tap (a success buzz when finishing it). */
export function toggleTask(t: Task): Promise<void> {
  if (t.doneAt === null) haptics.success()
  else haptics.tap()
  return update('tasks', t.id, { doneAt: t.doneAt === null ? Date.now() : null })
}
