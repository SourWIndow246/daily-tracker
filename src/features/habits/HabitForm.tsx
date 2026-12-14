import { useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { HABIT_COLORS, catBg } from '@/ui/colors'
import { cn } from '@/ui/cn'
import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { useSettings } from '@/core/settings'
import { create, remove, update } from '@/core/repo'
import type { CategoryColor, Habit } from '@/core/types'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { NumberStepper } from '@/ui/NumberStepper'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { EmptyState } from '@/ui/EmptyState'
import { useTargetFields } from './useTargetFields'
import { HabitReminderField } from './HabitReminderField'
import { HabitRestDays } from './HabitRestDays'
import { LinkButton } from './LinkButton'
import { reevaluateDay, useHabits } from './habits.data'
import { suggestIcon } from './habits.logic'
import { restDaysOf } from './habits.rest'
import { HABIT_ICONS, HABIT_ICON_NAMES } from './icons'

const optionClass = (selected: boolean) =>
  cn(
    'flex size-11 items-center justify-center rounded-md border transition-colors',
    selected
      ? 'border-accent bg-accent/10 text-ink'
      : 'border-line bg-surface text-ink-muted hover:bg-surface-2',
  )

const WEEKLY_CHOICES = [
  ['1', 'Once a week'],
  ['2', 'Twice a week'],
  ['3', '3 times'],
  ['more', 'More'],
] as const

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

interface FormProps {
  habit?: Habit
  nextOrder: number
}

function HabitFormBody({ habit, nextOrder }: FormProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()
  // Saving or cancelling returns to where the form was opened from (Today or Habits).
  const state: unknown = location.state
  const from =
    typeof state === 'object' && state !== null && 'from' in state && typeof state.from === 'string'
      ? state.from
      : '/habits'
  const [name, setName] = useState(habit?.name ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? 'Target')
  const [color, setColor] = useState<CategoryColor>(habit?.color ?? 'teal')
  // "Add weekly habit" opens the form with the weekly schedule preselected.
  const startsWeekly =
    typeof state === 'object' && state !== null && 'kind' in state && state.kind === 'weekly'
  const [kind, setKind] = useState<'daily' | 'weekly'>(
    habit?.schedule.kind ?? (startsWeekly ? 'weekly' : 'daily'),
  )
  const [times, setTimes] = useState(
    habit?.schedule.kind === 'weekly' ? habit.schedule.timesPerWeek : startsWeekly ? 1 : 3,
  )
  // Remind me (reminders feature): this habit's own reminder time, "HH:mm", or none.
  const [reminderTime, setReminderTime] = useState<string | undefined>(habit?.reminderTime)
  const [iconTouched, setIconTouched] = useState(Boolean(habit))
  // rest days: planned weekdays off (daily habits only)
  const { weekStartsOn } = useSettings()
  const [restDays, setRestDays] = useState<number[]>(habit ? [...restDaysOf(habit)] : [])
  const [error, setError] = useState<string>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const targetField = useTargetFields(habit) // count habits: target + unit

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving.current) return
    if (!name.trim()) {
      setError('Give your habit a name.')
      return
    }
    const schedule =
      kind === 'daily'
        ? ({ kind: 'daily' } as const)
        : ({ kind: 'weekly', timesPerWeek: times } as const)
    const counted = targetField.resolve()
    if (!counted) return
    saving.current = true
    setBusy(true)
    try {
      const base = {
        name: name.trim(),
        icon,
        color,
        schedule,
        reminderTime,
        restDays: kind === 'daily' ? restDays : [],
      }
      // On edit, undefined clears target and unit; on create they are simply left off.
      if (habit) await update('habits', habit.id, { ...base, ...counted })
      else {
        const fresh = {
          ...base,
          ...(counted.target !== undefined ? { target: counted.target } : {}),
          ...(counted.unit !== undefined ? { unit: counted.unit } : {}),
        }
        await create('habits', { ...fresh, archived: false, order: nextOrder })
      }
      // A new target re-decides today's done state only; earlier days keep what they were.
      if (habit && counted.target !== undefined && counted.target !== habit.target) {
        await reevaluateDay(habit.id, todayKey(), counted.target)
      }
      haptics.success()
      toast({ message: habit ? 'Habit saved' : 'Habit added', tone: 'success' })
      void navigate(from)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  async function toggleArchive() {
    if (!habit) return
    await update('habits', habit.id, { archived: !habit.archived })
    toast(habit.archived ? 'Habit restored' : 'Habit archived')
    void navigate(from)
  }

  async function doDelete() {
    if (!habit) return
    await remove('habits', habit.id)
    setConfirmDelete(false)
    haptics.warning()
    toast('Habit deleted')
    void navigate(from)
  }

  return (
    <>
      <PageHeader title={habit ? 'Edit habit' : 'New habit'} />
      <form onSubmit={(e) => void submit(e)} className="flex max-w-xl flex-col gap-5" noValidate>
        <Field label="Name" error={error}>
          {(p) => (
            <TextInput
              {...p}
              value={name}
              maxLength={80}
              autoComplete="off"
              placeholder="e.g. Read for 20 minutes"
              onChange={(e) => {
                setName(e.target.value)
                setError(undefined)
                const hint = suggestIcon(e.target.value)
                if (!iconTouched && hint) setIcon(hint)
              }}
            />
          )}
        </Field>

        <div className="flex flex-col gap-1.5">
          <span id="icon-label" className="text-sm font-medium">
            Icon
          </span>
          <RadioGroup.Root
            aria-labelledby="icon-label"
            value={icon}
            onValueChange={(v) => {
              setIcon(v)
              setIconTouched(true)
            }}
            className="flex flex-wrap gap-2"
          >
            {HABIT_ICON_NAMES.map((n) => {
              const Icon = HABIT_ICONS[n]
              return (
                <RadioGroup.Item
                  key={n}
                  value={n}
                  aria-label={n}
                  className={optionClass(icon === n)}
                >
                  {Icon && <Icon aria-hidden="true" className="size-5" />}
                </RadioGroup.Item>
              )
            })}
          </RadioGroup.Root>
        </div>

        <div className="flex flex-col gap-1.5">
          <span id="color-label" className="text-sm font-medium">
            Colour
          </span>
          <RadioGroup.Root
            aria-labelledby="color-label"
            value={color}
            onValueChange={(v) => setColor(v as CategoryColor)}
            className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2"
          >
            {HABIT_COLORS.map((c) => (
              <RadioGroup.Item
                key={c}
                value={c}
                aria-label={cap(c)}
                className={cn(
                  optionClass(color === c),
                  'w-full',
                  color === c && 'ring-2 ring-accent ring-offset-1 ring-offset-bg',
                )}
              >
                <span className={cn('size-6 rounded-full', catBg[c])} />
                <RadioGroup.Indicator className="sr-only">selected</RadioGroup.Indicator>
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </div>

        <div className="flex flex-col gap-1.5">
          <span id="schedule-label" className="text-sm font-medium">
            How often
          </span>
          <RadioGroup.Root
            aria-labelledby="schedule-label"
            value={kind}
            onValueChange={(v) => setKind(v === 'weekly' ? 'weekly' : 'daily')}
            className="flex flex-wrap gap-2"
          >
            {(['daily', 'weekly'] as const).map((k) => (
              <RadioGroup.Item
                key={k}
                value={k}
                className={cn(optionClass(kind === k), 'w-auto px-4 text-sm')}
              >
                {k === 'daily' ? 'Every day' : 'Weekly'}
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
          {kind === 'weekly' && (
            <>
              <RadioGroup.Root
                aria-label="Times per week"
                value={times <= 3 ? String(times) : 'more'}
                onValueChange={(v) => setTimes(v === 'more' ? 4 : Number(v))}
                className="mt-2 flex flex-wrap gap-2"
              >
                {WEEKLY_CHOICES.map(([v, label]) => (
                  <RadioGroup.Item
                    key={v}
                    value={v}
                    className={cn(
                      optionClass((times <= 3 ? String(times) : 'more') === v),
                      'w-auto px-4 text-sm',
                    )}
                  >
                    {label}
                  </RadioGroup.Item>
                ))}
              </RadioGroup.Root>
              {times > 3 && (
                <NumberStepper
                  label="times per week"
                  value={times}
                  min={4}
                  max={7}
                  format={(n) => `${n} a week`}
                  onChange={setTimes}
                  className="mt-2"
                />
              )}
            </>
          )}
        </div>

        {/* rest days (daily habits only) */}
        {kind === 'daily' && (
          <HabitRestDays value={restDays} onChange={setRestDays} weekStartsOn={weekStartsOn} />
        )}

        {/* Count habits: "Track a number" with target and unit. */}
        {targetField.fields}

        {/* Remind me: owned by the reminders feature (HabitReminderField). */}
        <HabitReminderField value={reminderTime} onChange={setReminderTime} />

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Save
          </Button>
          <LinkButton to={from} variant="secondary">
            Cancel
          </LinkButton>
        </div>
      </form>

      {habit && (
        <div className="mt-8 flex max-w-xl flex-wrap gap-2 border-t border-line pt-4">
          <Button variant="secondary" onClick={() => void toggleArchive()}>
            {habit.archived ? 'Restore habit' : 'Archive habit'}
          </Button>
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete habit
          </Button>
        </div>
      )}

      <Sheet
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this habit?"
        description="Its history goes with it. Archive it instead to keep the history."
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" onClick={() => void doDelete()}>
            Yes, delete
          </Button>
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </>
  )
}

/** Create (`/habits/new`) or edit (`/habits/:id`) a habit. */
export function HabitForm() {
  const { id } = useParams()
  const habits = useHabits()
  if (!habits) return <Skeleton className="h-64 w-full" />
  const nextOrder = habits.reduce((m, h) => Math.max(m, h.order + 1), 0)
  if (!id) return <HabitFormBody nextOrder={nextOrder} />
  const habit = habits.find((h) => h.id === id)
  if (!habit) {
    return (
      <EmptyState
        title="Couldn't find that habit"
        action={<LinkButton to="/habits">Back to habits</LinkButton>}
      />
    )
  }
  return <HabitFormBody key={habit.id} habit={habit} nextOrder={nextOrder} />
}
