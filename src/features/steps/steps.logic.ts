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
export function stepsSub(steps: number | null, goal: number): string {
  if (steps === null) return 'Nothing recorded for this day'
  const { reached, percent } = stepsProgress(steps, goal)
  if (reached) return 'Goal reached'
  return `${percent}% of ${formatSteps(goal)} · ${formatSteps(goal - steps)} to go`
}

/**
 * True when a live count crosses the goal from below. A first reading, an empty start (0 or null,
 * which is how a still-loading day looks) or a count that was already past the goal never counts,
 * so opening the card on a finished day stays quiet.
 */
export function crossedGoal(prev: number | null, next: number | null, goal: number): boolean {
  if (goal <= 0 || prev === null || prev <= 0 || next === null) return false
  return prev < goal && next >= goal
}
