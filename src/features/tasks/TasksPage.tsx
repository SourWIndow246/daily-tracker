import { useState } from 'react'
import { ListChecks, Plus, Timer } from 'lucide-react'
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
import { startFocus, useFocusSessions } from '@/features/focus/focus.data'
import { totals, perTask } from '@/features/focus/focus.stats'
import { FocusStatsLine } from '@/features/focus/FocusStats'
import { FocusLengths } from '@/features/focus/FocusLengths'
import { useSettings } from '@/core/settings'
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
  const sessions = useFocusSessions()
  const { weekStartsOn } = useSettings()
  const [lengths, setLengths] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const { toast } = useToast()
  const [now] = useState(() => Date.now())
  const today = todayKey()

  if (!tasks) return <Skeleton className="h-40 w-full" />

  const groups = groupTasks(tasks, today)
  const stats = totals(sessions ?? [], today, weekStartsOn)
  const taskMinutes = perTask(sessions ?? [])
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
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                void startFocus({}, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
              }}
            >
              <Timer aria-hidden="true" className="size-4" />
              Start focus
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" className="size-4" />
              Add task
            </Button>
          </div>
        }
      />
      <FocusStatsLine today={stats.today} week={stats.week} />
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
                    focusMinutes={taskMinutes.get(t.id) ?? 0}
                    onFocus={(x, o) => void startFocus({ taskId: x.id, title: x.title }, o)}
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
      <Button variant="ghost" className="mt-4" onClick={() => setLengths(true)}>
        Focus timer lengths
      </Button>
      <Sheet open={lengths} onOpenChange={setLengths} title="Focus timer lengths">
        <FocusLengths />
      </Sheet>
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
