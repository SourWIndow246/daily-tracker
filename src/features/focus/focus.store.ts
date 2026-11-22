/**
 * The one running timer for this device: a tiny external store over localStorage (device-local,
 * never synced). State is only ever the timestamps from `focus.timer.ts`, so a reload or app kill
 * resumes exactly where it was. Components read it with `useFocusTimer()`.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { cancelEnd, scheduleEnd } from './focus.notify'
import {
  FOCUS_STORAGE_KEY,
  addTime,
  endAt,
  finish as finishTimer,
  isFinished,
  parse,
  pause as pauseTimer,
  resume as resumeTimer,
  serialize,
  start as startTimer,
  startBreak as startBreakTimer,
  stop as stopTimer,
  type FocusTimer,
  type SessionDraft,
  type StartOptions,
} from './focus.timer'

function read(): FocusTimer | null {
  try {
    return parse(localStorage.getItem(FOCUS_STORAGE_KEY))
  } catch {
    return null
  }
}

let timer: FocusTimer | null = read()
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

/** Keep the OS alert in step with the timer: scheduled while running, cancelled otherwise. */
function syncAlert(t: FocusTimer | null): void {
  const at = t ? endAt(t) : null
  if (t && at !== null) void scheduleEnd({ at, phase: t.phase, title: t.title })
  else void cancelEnd()
}

function set(next: FocusTimer | null): void {
  timer = next
  try {
    if (next) localStorage.setItem(FOCUS_STORAGE_KEY, serialize(next))
    else localStorage.removeItem(FOCUS_STORAGE_KEY)
  } catch {
    // Storage blocked: the timer still works for this session.
  }
  syncAlert(next)
  emit()
}

export const getTimer = (): FocusTimer | null => timer

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

if (typeof window !== 'undefined') {
  // Another tab changed the timer.
  window.addEventListener('storage', (e) => {
    if (e.key === FOCUS_STORAGE_KEY) {
      timer = read()
      emit()
    }
  })
}

export function useFocusTimer(): FocusTimer | null {
  return useSyncExternalStore(subscribe, getTimer, getTimer)
}

/** Re-render at `everyMs` while `active`, and straight away when the app/tab becomes visible. */
export function useNow(active: boolean, everyMs = 250): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const tick = (): void => setNow(Date.now())
    tick()
    const id = setInterval(tick, everyMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [active, everyMs])
  return now
}

export const focusStore = {
  start: (opts: StartOptions, now = Date.now()): void => set(startTimer(opts, now)),
  pause(now = Date.now()): void {
    if (timer) set(pauseTimer(timer, now))
  },
  resume(now = Date.now()): void {
    if (timer) set(resumeTimer(timer, now))
  },
  addFive(): void {
    if (timer) set(addTime(timer))
  },
  /** Stop early. Clears the timer and returns the session to log (null under a minute). */
  stop(now = Date.now()): SessionDraft | null {
    const draft = timer ? stopTimer(timer, now) : null
    set(null)
    return draft
  },
  /**
   * If the timer has run out, clear it and return what finished (and the row to log for a focus
   * phase). Called from the focus host so it also works when the app comes back after the end.
   */
  settle(now = Date.now()): { timer: FocusTimer; draft: SessionDraft | null } | null {
    if (!timer || !isFinished(timer, now)) return null
    const done = timer
    set(null)
    return { timer: done, draft: finishTimer(done) }
  },
  startBreak(from: FocusTimer, minutes: number, now = Date.now()): void {
    set(startBreakTimer(from, minutes, now))
  },
  clear: (): void => set(null),
  /** For tests: drop in-memory state and re-read storage. */
  reload(): void {
    timer = read()
    emit()
  },
}
