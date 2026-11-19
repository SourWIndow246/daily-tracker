import { useState, type FormEvent } from 'react'
import { todayKey } from '@/core/dates'
import type { DateKey, Task } from '@/core/types'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { Field } from '@/ui/Field'
import { Scale, type ScaleValue } from '@/ui/Scale'
import { TextInput } from '@/ui/TextInput'
import { resolveDue, type DueChoice } from './logic'

export interface TaskValues {
  title: string
  dueDate: DateKey | null
  priority: 1 | 2 | 3
}

const DUE: { id: DueChoice; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'pick', label: 'Pick a date' },
  { id: 'none', label: 'No date' },
]

function initialChoice(due: DateKey | null | undefined, today: DateKey): DueChoice {
  if (due === undefined || due === null) return due === null ? 'none' : 'today'
  return due === today ? 'today' : 'pick'
}

export function TaskForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Pick<Task, 'title' | 'dueDate' | 'priority'>
  submitLabel: string
  onSubmit: (values: TaskValues) => Promise<void> | void
}) {
  const today = todayKey()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [choice, setChoice] = useState<DueChoice>(initialChoice(initial?.dueDate, today))
  const [picked, setPicked] = useState(
    initial?.dueDate && initial.dueDate !== today ? initial.dueDate : '',
  )
  const [priority, setPriority] = useState<1 | 2 | 3>(initial?.priority ?? 2)
  const [titleError, setTitleError] = useState<string>()
  const [dueError, setDueError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = title.trim()
    const due = resolveDue(choice, picked, today)
    setTitleError(clean ? undefined : 'Give the task a title.')
    setDueError(due === undefined ? 'Pick a date, or choose another option.' : undefined)
    if (!clean || due === undefined) return
    setBusy(true)
    try {
      await onSubmit({ title: clean, dueDate: due, priority })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Task" error={titleError}>
        {(p) => (
          <TextInput
            {...p}
            maxLength={140}
            autoComplete="off"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Due</legend>
        <div className="flex flex-wrap gap-2">
          {DUE.map((d) => (
            <Chip key={d.id} selected={choice === d.id} onClick={() => setChoice(d.id)}>
              {d.label}
            </Chip>
          ))}
        </div>
        {choice === 'pick' && (
          <Field label="Due date" error={dueError}>
            {(p) => (
              <TextInput
                {...p}
                type="date"
                value={picked}
                onChange={(e) => setPicked(e.target.value)}
              />
            )}
          </Field>
        )}
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <span aria-hidden="true" className="text-sm font-medium">
          Priority
        </span>
        <Scale
          label="Priority"
          max={3}
          labels={['Low', 'Medium', 'High']}
          value={priority}
          onChange={(v: ScaleValue) => setPriority(v as 1 | 2 | 3)}
          renderOption={(v) => ['Low', 'Medium', 'High'][v - 1]}
        />
      </div>
      <Button type="submit" block disabled={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
