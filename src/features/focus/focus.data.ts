import { useMemo } from 'react'
import { toKey } from '@/core/dates'
import { create, useRows } from '@/core/repo'
import { getSettings } from '@/core/settings'
import type { FocusSession } from '@/core/types'
import { focusStore, getTimer } from './focus.store'
import { perTask } from './focus.stats'
import type { SessionDraft } from './focus.timer'
import { focusUi } from './focus.ui'

/** Write a finished or stopped session. The day is the day it started. */
export function logSession(d: SessionDraft): Promise<FocusSession> {
  return create('focusSessions', {
    date: toKey(new Date(d.startedAt)),
    startedAt: d.startedAt,
    minutes: d.minutes,
    taskId: d.taskId,
    ...(d.label ? { label: d.label } : {}),
  })
}

export function useFocusSessions(): FocusSession[] | undefined {
  return useRows('focusSessions')
}

/** Total focused minutes per task id, or undefined while loading. */
export function useTaskFocusMinutes(): Map<string, number> | undefined {
  const rows = useFocusSessions()
  return useMemo(() => (rows ? perTask(rows) : undefined), [rows])
}

/**
 * Start focusing (on a task or freely) and open the view, growing from `origin`. If a timer is
 * already running this just reopens it rather than replacing it.
 */
export async function startFocus(
  target: { taskId?: string | null; title?: string },
  origin?: { x: number; y: number },
): Promise<void> {
  if (!getTimer()) {
    const { focus } = await getSettings()
    if (!getTimer()) focusStore.start({ ...target, minutes: focus.minutes })
  }
  focusUi.open(origin)
}
