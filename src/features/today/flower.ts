import type { CategoryColor, Habit } from '@/core/types'

/** A habit of the day: a sprout until it is done, then it opens. */
export interface Flower {
  id: string
  color: CategoryColor
  open: boolean
}

export const toFlower = ({ habit, done }: { habit: Habit; done: boolean }): Flower => ({
  id: habit.id,
  color: habit.color,
  open: done,
})
