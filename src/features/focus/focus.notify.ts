/**
 * "Time is up" alert for the focus timer: the Notification API, only if the person already allowed
 * it; otherwise the focus view chimes when the tab is back. Never throws: an alert is a nicety, the
 * timer itself is timestamp-based.
 */
let timer: ReturnType<typeof setTimeout> | undefined

export interface EndAlert {
  at: number
  phase: 'focus' | 'break'
  title: string
}

function copy(a: EndAlert): { title: string; body: string } {
  return a.phase === 'focus'
    ? { title: 'Focus session done', body: a.title ? `Nice work on ${a.title}` : 'Nice work' }
    : { title: 'Break over', body: 'Ready for another round?' }
}

export function scheduleEnd(a: EndAlert): void {
  cancelEnd()
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  timer = setTimeout(
    () => {
      if (!document.hidden) return
      const { title, body } = copy(a)
      try {
        new Notification(title, { body })
      } catch {
        // No alert; the countdown still ends on time.
      }
    },
    Math.max(0, a.at - Date.now()),
  )
}

export function cancelEnd(): void {
  clearTimeout(timer)
  timer = undefined
}

/** A short two-note chime for when the tab (or app) comes back after the timer ended. */
export function chime(): void {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const t0 = ctx.currentTime
    for (const [i, f] of [660, 880].entries()) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t0 + i * 0.18)
      g.gain.exponentialRampToValueAtTime(0.12, t0 + i * 0.18 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.4)
      o.connect(g).connect(ctx.destination)
      o.start(t0 + i * 0.18)
      o.stop(t0 + i * 0.18 + 0.45)
    }
    setTimeout(() => void ctx.close(), 1200)
  } catch {
    // Audio not allowed before a gesture; the visual moment is enough.
  }
}
