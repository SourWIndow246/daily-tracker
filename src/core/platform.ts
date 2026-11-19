interface CapacitorGlobal {
  isNativePlatform?: () => boolean
}

/**
 * True inside the Android app (Capacitor's native shell). Capacitor injects `window.Capacitor` before
 * any page script runs, so reading it is the same check as `Capacitor.isNativePlatform()` without
 * pulling Capacitor's runtime into the web bundle.
 */
export function isNative(): boolean {
  if (typeof window === 'undefined') return false
  const cap = (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor
  return cap?.isNativePlatform?.() === true
}
