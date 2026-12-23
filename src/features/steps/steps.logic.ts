const nf = new Intl.NumberFormat('en-IN')

/** "6,420", "1,02,345". */
export const formatSteps = (n: number): string => nf.format(Math.max(0, Math.round(n)))

export interface StepsProgress {
  /** 0..1, how much of the goal is done. */
  ratio: number
  /** Whole percent, capped at 100 so a 14,000 step day still reads "100%". */
  percent: number
  reached: boolean
}

export function stepsProgress(steps: number, goal: number): StepsProgress {
  const ratio = goal > 0 ? Math.min(1, Math.max(0, steps / goal)) : 0
  return { ratio, percent: Math.floor(ratio * 100), reached: goal > 0 && steps >= goal }
}

/** The line under the number: what is left, or that the goal is done. */
export function stepsSub(steps: number, goal: number): string {
  const { reached, percent } = stepsProgress(steps, goal)
  if (reached) return 'Goal reached'
  return `${percent}% of ${formatSteps(goal)} · ${formatSteps(goal - steps)} to go`
}

/**
 * True when a live count crosses the goal from below. A start from 0 or a count that was already past
 * the goal never counts, so opening the card on a finished day stays quiet.
 */
export function crossedGoal(prev: number, next: number, goal: number): boolean {
  if (goal <= 0 || prev <= 0) return false
  return prev < goal && next >= goal
}
