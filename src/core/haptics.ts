import { isNative } from './platform'

/**
 * Tiny haptic feedback helper. Native app: Capacitor Haptics (lazy-loaded so the web bundle
 * stays lean). Web: navigator.vibrate where supported. Always fire-and-forget; never throws.
 */
type Kind = 'tap' | 'select' | 'success' | 'warning'

const WEB_PATTERN: Record<Kind, number | number[]> = {
  tap: 8,
  select: 5,
  success: [10, 40, 14],
  warning: [20, 60, 20],
}

async function fire(kind: Kind): Promise<void> {
  try {
    if (isNative()) {
      const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics')
      if (kind === 'tap') await Haptics.impact({ style: ImpactStyle.Light })
      else if (kind === 'select') await Haptics.selectionChanged()
      else if (kind === 'success') await Haptics.notification({ type: NotificationType.Success })
      else await Haptics.notification({ type: NotificationType.Warning })
      return
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(WEB_PATTERN[kind])
    }
  } catch {
    // Haptics are a nicety; ignore unsupported devices.
  }
}

export const tap = (): void => void fire('tap')
export const select = (): void => void fire('select')
export const success = (): void => void fire('success')
export const warning = (): void => void fire('warning')
