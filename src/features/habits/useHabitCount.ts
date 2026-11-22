import * as haptics from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { addHabitCount, setHabitCount } from './habits.data'
import { isCountDone, stepFor, type CountFields } from './habits.count'

type CountTarget = { id: string } & CountFields

/** Tap and sheet handlers for count habits on `date`; each write reads the latest stored count. */
export function useHabitCount(date: DateKey) {
  /** Add one step; buzzes harder on the tap that reaches the target. */
  const tap = (habit: CountTarget, current: number) => {
    const step = stepFor(habit.target)
    if (!isCountDone(current, habit.target) && isCountDone(current + step, habit.target)) {
      haptics.success()
    } else haptics.tap()
    void addHabitCount(habit, date, step)
  }
  /** Set the count to `next` (absolute), from the sheet. */
  const set = (habit: CountTarget, current: number, next: number) => {
    if (!isCountDone(current, habit.target) && isCountDone(next, habit.target)) haptics.success()
    else haptics.tap()
    void setHabitCount(habit, date, next)
  }
  return { tap, set }
}
