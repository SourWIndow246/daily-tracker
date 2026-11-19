import { update } from '@/core/repo'
import type { Task } from '@/core/types'

/** Complete or reopen a task. */
export function toggleTask(t: Task): Promise<void> {
  return update('tasks', t.id, { doneAt: t.doneAt === null ? Date.now() : null })
}
