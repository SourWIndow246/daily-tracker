import { isNative } from './platform'
import { withLockSuspended } from './lockState'

/** Whether this phone can show a fingerprint prompt. False on the web and when none is enrolled. */
export async function biometricAvailable(): Promise<boolean> {
  if (!isNative()) return false
  try {
    const { NativeBiometric } = await import('@capgo/capacitor-native-biometric')
    const r = await NativeBiometric.isAvailable({ useFallback: false })
    return r.isAvailable
  } catch {
    return false
  }
}

/** Ask for a fingerprint. Resolves true only on success; cancel, failure and "no plugin" are all false. */
export async function verifyBiometric(reason = 'Unlock Daily'): Promise<boolean> {
  if (!isNative()) return false
  try {
    const { NativeBiometric } = await import('@capgo/capacitor-native-biometric')
    await withLockSuspended(() =>
      NativeBiometric.verifyIdentity({
        reason,
        title: reason,
        negativeButtonText: 'Use PIN',
        useFallback: false,
        maxAttempts: 3,
      }),
    )
    return true
  } catch {
    return false
  }
}

/** Hide the app in the Recents screen (and block screenshots) while the lock is on. Android only. */
export async function setPrivacyScreen(on: boolean): Promise<void> {
  if (!isNative()) return
  try {
    const { PrivacyScreen } = await import('@capacitor-community/privacy-screen')
    await (on ? PrivacyScreen.enable() : PrivacyScreen.disable())
  } catch {
    // Plugin missing: the lock still works, only the Recents preview is unprotected.
  }
}
