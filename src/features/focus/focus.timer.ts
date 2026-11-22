/**
 * Focus timer as pure functions. Everything derives from timestamps (`Date.now()` values passed
 * in), never from interval ticks, so a locked screen, a backgrounded tab or a killed app cannot
 * make the timer drift. The shape is JSON-safe so it can be persisted on this device.
 */
import { z } from 'zod'

export type FocusPhase = 'focus' | 'break'

export interface FocusTimer {
  phase: FocusPhase
  /** Task being focused on, or null for a free session. */
  taskId: string | null
  /** Title snapshot for display and the session label (never truncated in the UI). */
  title: string
  /** Epoch ms the session first started (what a logged session records). */
  startedAt: number
  /** Planned length of this phase in ms, including any "+5 min". */
  durationMs: number
  /** Time already used up before the current running segment (all of it while paused). */
  accruedMs: number
  /** Epoch ms the current running segment began; null while paused. */
  segmentStartedAt: number | null
}

export const MIN_MS = 60_000
export const ADD_MINUTES = 5
export const MAX_FOCUS_MINUTES = 600
const MAX_DURATION_MS = MAX_FOCUS_MINUTES * MIN_MS

export const DEFAULT_FOCUS = { minutes: 25, breakMinutes: 5 } as const

export interface StartOptions {
  taskId?: string | null
  title?: string
  minutes: number
  phase?: FocusPhase
}

const clampMinutes = (m: number): number => Math.min(MAX_FOCUS_MINUTES, Math.max(1, Math.round(m)))

export function start(opts: StartOptions, now: number): FocusTimer {
  return {
    phase: opts.phase ?? 'focus',
    taskId: opts.taskId ?? null,
    title: (opts.title ?? '').slice(0, 140),
    startedAt: now,
    durationMs: clampMinutes(opts.minutes) * MIN_MS,
    accruedMs: 0,
    segmentStartedAt: now,
  }
}

export const isRunning = (t: FocusTimer): boolean => t.segmentStartedAt !== null

/** Milliseconds used so far, capped at the planned length. */
export function elapsedMs(t: FocusTimer, now: number): number {
  const live = t.segmentStartedAt === null ? 0 : Math.max(0, now - t.segmentStartedAt)
  return Math.min(t.durationMs, t.accruedMs + live)
}

export function remainingMs(t: FocusTimer, now: number): number {
  return t.durationMs - elapsedMs(t, now)
}

export function isFinished(t: FocusTimer, now: number): boolean {
  return remainingMs(t, now) <= 0
}

/** Epoch ms the timer will end if left running; null while paused. */
export function endAt(t: FocusTimer): number | null {
  return t.segmentStartedAt === null ? null : t.segmentStartedAt + t.durationMs - t.accruedMs
}

export function pause(t: FocusTimer, now: number): FocusTimer {
  if (t.segmentStartedAt === null) return t
  return { ...t, accruedMs: elapsedMs(t, now), segmentStartedAt: null }
}

export function resume(t: FocusTimer, now: number): FocusTimer {
  if (t.segmentStartedAt !== null || isFinished(t, now)) return t
  return { ...t, segmentStartedAt: now }
}

/** Extend by `minutes` (default 5), up to the 600 minute cap. Works while running or paused. */
export function addTime(t: FocusTimer, minutes = ADD_MINUTES): FocusTimer {
  return { ...t, durationMs: Math.min(MAX_DURATION_MS, t.durationMs + minutes * MIN_MS) }
}

/**
 * Whole minutes focused so far; what stopping early logs. Breaks never log.
 * Under a minute is not worth a row, so it returns 0.
 */
export function loggableMinutes(t: FocusTimer, now: number): number {
  if (t.phase !== 'focus') return 0
  return Math.min(MAX_FOCUS_MINUTES, Math.floor(elapsedMs(t, now) / MIN_MS))
}

export interface SessionDraft {
  startedAt: number
  minutes: number
  taskId: string | null
  label?: string
}

/** The row to log for `minutes` focused, or null when there is nothing to log. */
export function toSession(t: FocusTimer, minutes: number): SessionDraft | null {
  if (t.phase !== 'focus' || minutes < 1) return null
  const label = t.taskId === null && t.title ? t.title.slice(0, 80) : undefined
  return { startedAt: t.startedAt, minutes, taskId: t.taskId, ...(label ? { label } : {}) }
}

/** Stop early: the session to log (if at least a minute was focused). */
export function stop(t: FocusTimer, now: number): SessionDraft | null {
  return toSession(t, loggableMinutes(t, now))
}

/** Natural finish: the whole planned length counts (whole minutes, at least 1). */
export function finish(t: FocusTimer): SessionDraft | null {
  return toSession(t, Math.max(1, Math.round(t.durationMs / MIN_MS)))
}

/** A break that follows a finished focus session on the same task. */
export function startBreak(t: FocusTimer, minutes: number, now: number): FocusTimer {
  return start({ taskId: t.taskId, title: t.title, minutes, phase: 'break' }, now)
}

// ---- Display ----------------------------------------------------------------------------

/**
 * Text for the polite live region. It only changes every 5 minutes, then in the last minute,
 * so a screen reader hears milestones rather than every second.
 */
export function milestone(remaining: number): string {
  if (remaining <= 0) return 'Time is up'
  const m = Math.ceil(remaining / MIN_MS)
  if (m <= 1) return 'Less than a minute left'
  return `About ${Math.ceil(m / 5) * 5} minutes left`
}

/** mm:ss (or h:mm:ss) for the big countdown; rounds up so 00:00 only shows at the end. */
export function clock(remaining: number): string {
  const s = Math.max(0, Math.ceil(remaining / 1000))
  const h = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  const pad = (n: number): string => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`
}

// ---- Persistence shape (device-local) ---------------------------------------------------

export const FOCUS_STORAGE_KEY = 'daily.focus.timer.v1'

const timerSchema = z.object({
  phase: z.enum(['focus', 'break']),
  taskId: z.string().nullable(),
  title: z.string().max(140),
  startedAt: z.number().int().nonnegative(),
  durationMs: z.number().int().min(MIN_MS).max(MAX_DURATION_MS),
  accruedMs: z.number().min(0),
  segmentStartedAt: z.number().int().nonnegative().nullable(),
})

export function serialize(t: FocusTimer): string {
  return JSON.stringify(t)
}

/** A stored timer, or null for missing, corrupt or out-of-range data. */
export function parse(raw: string | null | undefined): FocusTimer | null {
  if (!raw) return null
  try {
    const r = timerSchema.safeParse(JSON.parse(raw))
    return r.success ? r.data : null
  } catch {
    return null
  }
}
