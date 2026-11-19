import { useState } from 'react'
import { ListChecks, Plus } from 'lucide-react'
import { todayKey } from '@/core/dates'
import { remove, restore, update, useRows } from '@/core/repo'
import type { Task } from '@/core/types'
import * as haptics from '@/core/haptics'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { useToast } from '@/ui/Toast'
import { toggleTask } from './actions'
import { BUCKET_ORDER, groupTasks, isClearable, type TaskBucket } from './logic'
import { QuickAddTask } from './QuickAddTask'
import { TaskForm } from './TaskForm'
import { TaskRow } from './TaskRow'

const TITLES: Record<TaskBucket, string> = {
  overdue: 'Overdue',
  today: 'Today',
  upcoming: 'Upcoming',
  someday: 'Someday',
  done: 'Done',
}

export default function TasksPage() {
  const tasks = useRows('tasks')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const { toast } = useToast()
  const [now] = useState(() => Date.now())
  const today = todayKey()

  if (!tasks) return <Skeleton className="h-40 w-full" />

  const groups = groupTasks(tasks, today)
  const clearable = groups.done.filter((t) => isClearable(t, now))

  async function onDelete(t: Task) {
    haptics.warning()
    await remove('tasks', t.id)
    toast({
      message: 'Task deleted',
      action: {
        label: 'Undo',
        onClick: () => {
          void restore('tasks', t.id)
        },
      },
    })
  }

  async function clearOld() {
    await Promise.all(clearable.map((t) => remove('tasks', t.id)))
    toast(`Cleared ${clearable.length} old ${clearable.length === 1 ? 'task' : 'tasks'}`)
  }

  return (
    <>
      <PageHeader
        title="Tasks"
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-4" />
            Add task
          </Button>
        }
      />
      {tasks.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No tasks yet"
          description="Capture what needs doing. Anything unfinished carries over as overdue."
          action={<Button onClick={() => setAdding(true)}>Add your first task</Button>}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {BUCKET_ORDER.filter((k) => groups[k].length > 0).map((k) => (
            <section key={k} aria-labelledby={`tasks-${k}`}>
              <h2 id={`tasks-${k}`} className="mb-2 flex items-baseline gap-2 text-lg">
                {TITLES[k]}
                <span className="tabular text-sm text-ink-muted">{groups[k].length}</span>
              </h2>
              <AnimatedList
                className="shadow-1 overflow-hidden rounded-lg border border-line bg-surface"
                itemClassName="border-b border-line last:border-b-0"
                items={groups[k]}
                getKey={(t) => t.id}
                renderItem={(t) => (
                  <TaskRow
                    task={t}
                    bucket={k}
                    onToggle={(x) => void toggleTask(x)}
                    onEdit={setEditing}
                    onDelete={(x) => void onDelete(x)}
                  />
                )}
              />
              {k === 'done' && clearable.length > 0 && (
                <Button variant="ghost" className="mt-2" onClick={() => void clearOld()}>
                  Clear done older than 30 days ({clearable.length})
                </Button>
              )}
            </section>
          ))}
        </div>
      )}
      <Sheet open={adding} onOpenChange={setAdding} title="Add task">
        <QuickAddTask onDone={() => setAdding(false)} />
      </Sheet>
      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title="Edit task">
        {editing && (
          <TaskForm
            initial={editing}
            submitLabel="Save changes"
            onSubmit={async (v) => {
              await update('tasks', editing.id, v)
              setEditing(null)
            }}
          />
        )}
      </Sheet>
    </>
  )
}
