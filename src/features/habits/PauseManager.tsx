import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import type { DateKey } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { TextInput } from '@/ui/TextInput'
import { cn } from '@/ui/cn'
import { pauseLabel, shortDate, type PauseSpan } from './habits.rest'

export type PauseRow = PauseSpan & { id: string }

export interface NewPause {
  from: DateKey
  until: DateKey | null
  note?: string
}

export interface PauseManagerProps {
  pauses: readonly PauseRow[]
  today: DateKey
  onStart: (p: NewPause) => void | Promise<void>
  onResume: (p: PauseRow) => void | Promise<void>
  onDelete: (p: PauseRow) => void | Promise<void>
}

const describe = (p: PauseRow): string =>
  p.until === null
    ? `From ${shortDate(p.from)}, until you resume`
    : `${shortDate(p.from)} to ${shortDate(p.until)}`

/** Start a pause (from, until a date or "until I resume", optional note) and manage past ones. */
export function PauseManager({ pauses, today, onStart, onResume, onDelete }: PauseManagerProps) {
  const [from, setFrom] = useState<DateKey>(today)
  const [open, setOpen] = useState(true)
  const [until, setUntil] = useState<DateKey>('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()

  const live = pauses.filter((p) => p.deletedAt === null || p.deletedAt === undefined)
  const active = live.find((p) => p.from <= today && (p.until === null || p.until >= today))
  const sorted = [...live].sort((a, b) => (a.from < b.from ? 1 : -1))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!from) return setError('Choose when the pause starts.')
    if (!open && !until) return setError('Choose when it ends, or pick "Until I resume".')
    if (!open && until < from) return setError('The end date is before the start.')
    setError(undefined)
    const trimmed = note.trim()
    await onStart({ from, until: open ? null : until, ...(trimmed ? { note: trimmed } : {}) })
    setNote('')
  }

  const choice = (on: boolean) =>
    cn(
      'flex min-h-12 flex-1 items-center justify-center rounded-md border px-3 text-sm font-medium transition-colors duration-100',
      on ? 'border-accent bg-accent/10 text-ink' : 'border-line bg-surface text-ink-muted',
    )

  return (
    <div className="flex max-w-xl flex-col gap-4">
      {active && (
        <Card>
          <p className="m-0 font-medium">{pauseLabel(active)}</p>
          {active.note && (
            <p className="m-0 text-sm text-ink-muted [overflow-wrap:anywhere]">{active.note}</p>
          )}
          <Button className="mt-3 min-h-12" onClick={() => void onResume(active)}>
            Resume today
          </Button>
        </Card>
      )}
      <Card>
        <CardHeader
          title="Pause habits"
          subtitle="Streaks and rates skip these days. Nothing counts as missed."
        />
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
          <Field label="From">
            {(p) => (
              <TextInput
                {...p}
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            )}
          </Field>
          <div role="group" aria-label="Until" className="flex flex-col gap-2">
            <span className="text-sm font-medium">Until</span>
            <div className="flex gap-2">
              <button
                type="button"
                aria-pressed={open}
                onClick={() => setOpen(true)}
                className={choice(open)}
              >
                Until I resume
              </button>
              <button
                type="button"
                aria-pressed={!open}
                onClick={() => setOpen(false)}
                className={choice(!open)}
              >
                A date
              </button>
            </div>
            {!open && (
              <Field label="End date" error={error}>
                {(p) => (
                  <TextInput
                    {...p}
                    type="date"
                    min={from}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                )}
              </Field>
            )}
          </div>
          <Field label="Note (optional)">
            {(p) => (
              <TextInput
                {...p}
                value={note}
                maxLength={80}
                autoComplete="off"
                placeholder="e.g. Holiday"
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          {open && error && (
            <p role="alert" className="m-0 text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" className="min-h-12">
            Start pause
          </Button>
        </form>
      </Card>
      {sorted.length > 0 && (
        <section aria-label="Pauses">
          <h2 className="mb-2 px-1 text-sm font-semibold text-ink-muted">Pauses</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {sorted.map((p) => (
              <li key={p.id} className="flex items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="block font-medium">{describe(p)}</span>
                  {p.note && <span className="block text-sm text-ink-muted">{p.note}</span>}
                </span>
                <button
                  type="button"
                  aria-label={`Delete pause ${describe(p)}`}
                  onClick={() => void onDelete(p)}
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-2 hover:text-ink"
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
