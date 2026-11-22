import { useMemo } from 'react'
import { create, remove, update, useRows } from '@/core/repo'
import type { DateKey } from '@/core/types'
import type { NewPause, PauseRow } from './PauseManager'
import { pauseOn, resumeOutcome, type PauseSpan } from './habits.rest'

/** Live pauses with ids; `undefined` while loading. */
export function usePauseRows(): PauseRow[] | undefined {
  return useRows('pauses')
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

/** Starts a pause. The data layer does not check the order of the dates, so callers do. */
export async function addPause(p: NewPause): Promise<void> {
  if (p.until !== null && p.until < p.from) return
  await create('pauses', {
    from: p.from,
    until: p.until,
    ...(p.note ? { note: p.note } : {}),
  })
}

export async function deletePause(p: PauseRow): Promise<void> {
  await remove('pauses', p.id)
}

/** Ends the pause today: deleted when it starts today or later, otherwise it ends yesterday. */
export async function resumePause(p: PauseRow, today: DateKey): Promise<void> {
  const out = resumeOutcome(p, today)
  if (out.kind === 'delete') await deletePause(p)
  else await update('pauses', p.id, { until: out.until })
}
