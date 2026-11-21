import { useState, type FormEvent } from 'react'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { TextArea } from '@/ui/TextArea'
import { TextInput } from '@/ui/TextInput'
import { cn } from '@/ui/cn'
import type { BadHabitInput } from './badHabits.data'
import { SUGGESTIONS } from './badHabits.logic'

interface Props {
  initial?: BadHabitInput
  submitLabel: string
  /** Show tap-to-fill example names (for the very first habit). */
  suggestions?: boolean
  onSubmit: (input: BadHabitInput) => Promise<void> | void
  onCancel?: () => void
}

/** Name plus an optional "why I'm quitting" note. */
export function BadHabitForm({ initial, submitLabel, suggestions, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Give it a name.')
      return
    }
    setBusy(true)
    try {
      await onSubmit({ name, note })
      if (!initial) {
        setName('')
        setNote('')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 text-left" noValidate>
      <Field label="What do you want to stop?" error={error}>
        {(p) => (
          <TextInput
            {...p}
            value={name}
            maxLength={80}
            autoComplete="off"
            placeholder="e.g. Doomscrolling"
            onChange={(e) => {
              setName(e.target.value)
              setError(undefined)
            }}
          />
        )}
      </Field>
      {suggestions && (
        <div role="group" aria-label="Ideas" className="-mt-1 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setName(s)
                setError(undefined)
              }}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm font-medium transition-colors',
                name === s
                  ? 'border-accent bg-accent/10 text-ink'
                  : 'border-line bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <Field label="Why I'm quitting (optional)">
        {(p) => (
          <TextArea
            {...p}
            rows={2}
            value={note}
            maxLength={300}
            placeholder="A reminder for the hard days"
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
