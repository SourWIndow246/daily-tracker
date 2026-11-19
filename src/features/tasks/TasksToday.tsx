import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toKey } from '@/core/dates'
import { create, useRows } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { toggleTask } from './actions'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { TextInput } from '@/ui/TextInput'
import { bucket } from './logic'
import { TaskRow } from './TaskRow'

export function TasksToday({ date }: { date: DateKey }) {
  const tasks = useRows('tasks')
  const [title, setTitle] = useState('')

  const list = (tasks ?? [])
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

  async function add(e: FormEvent) {
    e.preventDefault()
    const clean = title.trim()
    if (!clean) return
    await create('tasks', { title: clean, dueDate: date, priority: 2, doneAt: null })
    setTitle('')
  }

  return (
    <Card>
      <CardHeader
        level={3}
        title="Tasks"
        action={
          <Link to="/tasks" className="inline-flex min-h-11 items-center px-2 text-sm underline">
            All tasks
          </Link>
        }
      />
      {list.length === 0 ? (
        <p className="mb-3 text-sm text-ink-muted">
          Nothing due. Add something or enjoy the quiet.
        </p>
      ) : (
        <ul className="mb-3">
          {list.map((t) => (
            <TaskRow
              key={t.id}
              task={t}
              bucket={bucket(t, date)}
              onToggle={(x) => void toggleTask(x)}
            />
          ))}
        </ul>
      )}
      <form onSubmit={(e) => void add(e)} className="flex gap-2">
        <TextInput
          aria-label="Add a task for today"
          placeholder="Add a task"
          maxLength={140}
          autoComplete="off"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Button type="submit" variant="secondary">
          Add
        </Button>
      </form>
    </Card>
  )
}
