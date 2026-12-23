/**
 * Tiny haptic feedback helper: navigator.vibrate where supported. Fire-and-forget; never throws.
 */
type Kind = 'tap' | 'select' | 'success' | 'warning'

const PATTERN: Record<Kind, number | number[]> = {
  tap: 8,
  select: 5,
  success: [10, 40, 14],
  warning: [20, 60, 20],
}

function fire(kind: Kind): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERN[kind])
    }
  } catch {
    // Haptics are a nicety; ignore unsupported devices.
  }
}

export const tap = (): void => fire('tap')
export const select = (): void => fire('select')
export const success = (): void => fire('success')
export const warning = (): void => fire('warning')
