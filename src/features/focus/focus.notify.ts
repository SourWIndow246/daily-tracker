/**
 * "Time is up" alert for the focus timer. Android: a local notification at the end time (ids
 * 5000 to 5009, the reminders channel), so it fires with the screen locked. Web: the Notification
 * API, only if the person already allowed it; otherwise the focus view chimes when the tab is back.
 * Never throws: an alert is a nicety, the timer itself is timestamp-based.
 */
import { REMINDER_CHANNEL_ID, REMINDER_SMALL_ICON } from '@/core/reminders'
import { isNative } from '@/core/platform'

/** Notification ids owned by the focus timer. */
export const FOCUS_NOTIFICATION_ID = 5000
const FOCUS_IDS = Array.from({ length: 10 }, (_, i) => ({ id: FOCUS_NOTIFICATION_ID + i }))

let webTimer: ReturnType<typeof setTimeout> | undefined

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

export async function scheduleEnd(a: EndAlert): Promise<void> {
  await cancelEnd()
  try {
    if (isNative()) {
      const { LocalNotifications } = await import('@capacitor/local-notifications')
      const perm = await LocalNotifications.checkPermissions()
      const granted =
        perm.display === 'granted' ||
        (perm.display === 'prompt' &&
          (await LocalNotifications.requestPermissions()).display === 'granted')
      if (!granted) return
      await LocalNotifications.createChannel({
        id: REMINDER_CHANNEL_ID,
        name: 'Daily reminders',
        description: 'Your check-in, evening log and water reminders',
        importance: 3,
        visibility: 1,
      })
      await LocalNotifications.schedule({
        notifications: [
          {
            id: FOCUS_NOTIFICATION_ID,
            ...copy(a),
            channelId: REMINDER_CHANNEL_ID,
            smallIcon: REMINDER_SMALL_ICON,
            schedule: { at: new Date(a.at), allowWhileIdle: true },
          },
        ],
      })
      return
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      webTimer = setTimeout(
        () => {
          if (typeof document !== 'undefined' && document.hidden) {
            const { title, body } = copy(a)
            new Notification(title, { body })
          }
        },
        Math.max(0, a.at - Date.now()),
      )
    }
  } catch {
    // No alert; the countdown still ends on time.
  }
}

export async function cancelEnd(): Promise<void> {
  if (webTimer !== undefined) clearTimeout(webTimer)
  webTimer = undefined
  try {
    if (isNative()) {
      const { LocalNotifications } = await import('@capacitor/local-notifications')
      await LocalNotifications.cancel({ notifications: FOCUS_IDS })
    }
  } catch {
    // Nothing pending, or the plugin is unavailable.
  }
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
