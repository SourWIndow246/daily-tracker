import { useState, type FormEvent } from 'react'
import { create } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { LinkButton } from './LinkButton'
import { useHabits } from './habits.data'

/** Fast path: name a daily habit and go. Icon, colour and schedule can be refined later. */
export function NewHabitQuickAdd({ onDone }: { date: DateKey; onDone: () => void }) {
  const { toast } = useToast()
  const habits = useHabits()
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Give your habit a name.')
      return
    }
    const order = (habits ?? []).reduce((m, h) => Math.max(m, h.order + 1), 0)
    await create('habits', {
      name: name.trim(),
      icon: 'Target',
      color: 'teal',
      schedule: { kind: 'daily' },
      archived: false,
      order,
    })
    toast({ message: 'Habit added', tone: 'success' })
    onDone()
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
      <Field label="Habit name" error={error}>
        {(p) => (
          <TextInput
            {...p}
            value={name}
            maxLength={80}
            placeholder="e.g. Stretch for 5 minutes"
            onChange={(e) => {
              setName(e.target.value)
              setError(undefined)
            }}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Add habit</Button>
        <LinkButton to="/habits/new" variant="secondary" onClick={onDone}>
          More options
        </LinkButton>
      </div>
    </form>
  )
}
