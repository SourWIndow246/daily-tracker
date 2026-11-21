import { useState, type FormEvent, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { isNative } from '@/core/platform'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import type { Gender } from '@/core/types'
import { Field } from '@/ui/Field'
import { GenderPicker } from '@/ui/GenderPicker'
import { TextInput } from '@/ui/TextInput'
import { STARTER_HABITS } from './starterHabits'

export function NameStep({
  name,
  onName,
  onNext,
}: {
  name: string
  onName: (v: string) => void
  onNext: () => void
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onNext()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field
        label="Your first name"
        hint="Everything stays on this device until you choose to sync."
      >
        {(p) => (
          <TextInput
            {...p}
            value={name}
            maxLength={80}
            autoComplete="given-name"
            placeholder="Sam"
            onChange={(e) => onName(e.target.value)}
          />
        )}
      </Field>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1">
          Next
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            onName('')
            onNext()
          }}
        >
          Skip
        </Button>
      </div>
    </form>
  )
}

export function GenderStep({
  gender,
  onGender,
  onNext,
}: {
  gender: Gender | null
  onGender: (g: Gender | null) => void
  onNext: () => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <GenderPicker value={gender} onChange={onGender} describedBy="gender-help" />
      <p id="gender-help" className="text-sm text-ink-muted">
        Used to tailor what Daily shows, like a cycle tracker. It stays on this device.
      </p>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onNext}>
          Next
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            onGender(null)
            onNext()
          }}
        >
          Skip
        </Button>
      </div>
    </div>
  )
}

export function HabitsStep({
  picked,
  onToggle,
  customs,
  onToggleCustom,
  onAddCustom,
  onNext,
}: {
  picked: readonly string[]
  onToggle: (id: string) => void
  customs: readonly string[]
  onToggleCustom: (name: string) => void
  onAddCustom: (name: string) => void
  onNext: () => void
}) {
  const [draft, setDraft] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    const v = draft.trim()
    if (v && !customs.includes(v)) onAddCustom(v)
    setDraft('')
  }
  const count = picked.length + customs.length
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Starter habits" className="flex flex-wrap gap-2">
        {STARTER_HABITS.map((h) => (
          <Chip key={h.id} selected={picked.includes(h.id)} onClick={() => onToggle(h.id)}>
            {h.name}
          </Chip>
        ))}
        {customs.map((c) => (
          <Chip
            key={c}
            selected
            onClick={() => onToggleCustom(c)}
            aria-label={`${c}, tap to remove`}
          >
            {c}
          </Chip>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <TextInput
          aria-label="Add your own habit"
          placeholder="Add your own"
          maxLength={60}
          autoComplete="off"
          enterKeyHint="done"
          autoCapitalize="sentences"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button type="submit" variant="secondary" aria-label="Add habit" disabled={!draft.trim()}>
          <Plus aria-hidden="true" className="size-4" />
        </Button>
      </form>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onNext}>
          {count > 0 ? `Next (${count} picked)` : 'Next'}
        </Button>
        <Button variant="ghost" onClick={onNext}>
          Skip
        </Button>
      </div>
    </div>
  )
}

function Row({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3">
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-ink-muted">{body}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function NudgeStep({ onFinish }: { onFinish: (to?: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Row title="Daily reminder" body="A gentle prompt to log your day.">
        {isNative() ? (
          <Button variant="secondary" onClick={() => onFinish('/settings/reminders')}>
            Set up
          </Button>
        ) : (
          <span className="block text-right text-sm text-ink-muted text-balance">
            Android app only
          </span>
        )}
      </Row>
      <Row title="Sync across devices" body="Sign in to keep your phone and laptop in step.">
        <Button
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={() => onFinish('/settings/sync')}
        >
          Sign in
        </Button>
      </Row>
      <Button className="mt-2" onClick={() => onFinish()}>
        Go to Today
      </Button>
      <Button variant="ghost" onClick={() => onFinish()}>
        Not now
      </Button>
    </div>
  )
}
