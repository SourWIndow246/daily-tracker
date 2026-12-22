import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { toKey } from '@/core/dates'
import { create, useRows } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { toggleTask } from './actions'
import { Button } from '@/ui/Button'
import { AnimatedList } from '@/ui/AnimatedList'
import { Card } from '@/ui/Card'
import { Collapse } from '@/ui/Collapse'
import { SectionHeader } from '@/ui/SectionHeader'
import { Skeleton } from '@/ui/Skeleton'
import { TextInput } from '@/ui/TextInput'
import { bucket } from './logic'
import { TaskRow } from './TaskRow'

export function TasksToday({ date }: { date: DateKey }) {
  const tasks = useRows('tasks')
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (adding) input.current?.focus()
  }, [adding])
  const addBtn = useRef<HTMLButtonElement>(null)

  if (!tasks) return <Skeleton className="h-32 w-full" />

  const list = tasks
    .filter((t) => {
      const b = bucket(t, date)
      if (b === 'overdue' || b === 'today') return true
      // Keep what was just ticked off visible (struck through) for the rest of the day.
      return (
        b === 'done' &&
        t.doneAt !== null &&
        toKey(new Date(t.doneAt)) === date &&
        (t.dueDate ?? date) <= date
      )
    })
    .sort(
      (a, b) => Number(a.doneAt !== null) - Number(b.doneAt !== null) || b.priority - a.priority,
    )

  const open = list.filter((t) => t.doneAt === null).length

  async function add(e: FormEvent) {
    e.preventDefault()
    const clean = title.trim()
    if (!clean || saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await create('tasks', { title: clean, dueDate: date, priority: 2, doneAt: null })
      setTitle('')
      setAdding(false)
      // Focus returns to the opener once the input has collapsed.
      requestAnimationFrame(() => addBtn.current?.focus())
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <Card compact>
      <SectionHeader
        title="Tasks"
        to="/tasks"
        subtitle={list.length > 0 ? `${open} to do` : undefined}
      />
      {list.length === 0 ? (
        <p className="my-3 text-sm text-ink-muted">No tasks for today</p>
      ) : (
        <AnimatedList
          className="my-2 flex flex-col gap-1"
          items={list}
          getKey={(t) => t.id}
          renderItem={(t) => (
            <TaskRow task={t} bucket={bucket(t, date)} onToggle={(x) => void toggleTask(x)} />
          )}
        />
      )}
      {!adding && (
        <Button ref={addBtn} variant="ghost" className="-ml-2" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" className="size-4" />
          Add task
        </Button>
      )}
      <Collapse show={adding}>
        <form onSubmit={(e) => void add(e)} className="flex gap-2">
          <TextInput
            aria-label="Add a task for today"
            placeholder="Add a task"
            maxLength={140}
            autoComplete="off"
            ref={input}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              if (!title.trim()) setAdding(false)
            }}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={busy}
            onMouseDown={(e) => e.preventDefault()}
          >
            Add
          </Button>
        </form>
      </Collapse>
    </Card>
  )
}
