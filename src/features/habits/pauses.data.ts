import { useMemo } from 'react'
import type { DateKey } from '@/core/types'
import type { NewPause, PauseRow } from './PauseManager'
import { pauseOn, resumeOutcome, type PauseSpan } from './habits.rest'

/*
 * Stage 1 placeholder: the `pauses` table lands with the data foundation. Until then there are
 * never any pauses and the writes do nothing.
 */
const NONE: PauseRow[] = []

/** Live pauses with ids; `undefined` while loading. */
export function usePauseRows(): PauseRow[] | undefined {
  return NONE
}

/** Live pauses; `undefined` while loading. */
export function usePauses(): PauseSpan[] | undefined {
  return usePauseRows()
}

/** The pause covering `date`, or null. */
export function usePauseOn(date: DateKey): PauseSpan | null {
  const pauses = usePauses()
  return useMemo(() => (pauses ? pauseOn(pauses, date) : null), [pauses, date])
}

export async function addPause(_p: NewPause): Promise<void> {
  await Promise.resolve()
}

export async function deletePause(_p: PauseRow): Promise<void> {
  await Promise.resolve()
}

/** Ends the pause today: deleted when it starts today or later, otherwise it ends yesterday. */
export async function resumePause(p: PauseRow, today: DateKey): Promise<void> {
  const out = resumeOutcome(p, today)
  if (out.kind === 'delete') await deletePause(p)
  await Promise.resolve()
}
