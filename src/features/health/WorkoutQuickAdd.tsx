import { useState, type FormEvent } from 'react'
import { create, useRows } from '@/core/repo'
import type { DateKey, Workout } from '@/core/types'
import { Button } from '@/ui/Button'
import { useToast } from '@/ui/Toast'
import { toWorkoutInput } from './inputs'
import { WorkoutFields } from './WorkoutFields'
import { validateWorkout, type WorkoutDraft, type WorkoutErrors } from './workoutForm'

interface Props {
  date: DateKey
  onDone: () => void
}

function Form({ date, onDone, last }: Props & { last: Workout | undefined }) {
  const { toast } = useToast()
  // Starts from the most recent workout so the usual type and length are one tap away.
  const [draft, setDraft] = useState<WorkoutDraft>({
    type: last?.type ?? 'Walk',
    minutes: last?.minutes ?? 0,
    intensity: last?.intensity ?? 2,
  })
  const [errors, setErrors] = useState<WorkoutErrors>({})

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = validateWorkout(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    try {
      await create('workouts', toWorkoutInput(date, draft))
      toast({ message: 'Workout logged', tone: 'success' })
      onDone()
    } catch {
      toast({ message: 'Could not save the workout.', tone: 'error' })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <WorkoutFields value={draft} onChange={setDraft} errors={errors} />
      <Button type="submit" block>
        Save workout
      </Button>
    </form>
  )
}

export function WorkoutQuickAdd({ date, onDone }: Props) {
  const workouts = useRows('workouts')
  if (workouts === undefined) return null
  const last = workouts.reduce<Workout | undefined>(
    (best, w) => (!best || w.createdAt > best.createdAt ? w : best),
    undefined,
  )
  return <Form date={date} onDone={onDone} last={last} />
}
