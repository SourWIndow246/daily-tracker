import { create } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { useToast } from '@/ui/Toast'
import { TaskForm } from './TaskForm'

export function QuickAddTask({ onDone }: { date?: DateKey; onDone: () => void }) {
  const { toast } = useToast()
  return (
    <TaskForm
      submitLabel="Add task"
      onSubmit={async (v) => {
        await create('tasks', { ...v, doneAt: null })
        toast('Task added')
        onDone()
      }}
    />
  )
}
