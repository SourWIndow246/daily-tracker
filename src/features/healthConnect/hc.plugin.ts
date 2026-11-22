import { registerPlugin } from '@capacitor/core'
import type { HealthConnectPlugin } from './hc.types'

/**
 * The app-local Android plugin (android/app/src/main/java/com/dailytracker/app/healthconnect).
 * Only imported dynamically and only inside the Android app; on the web every call just rejects.
 */
export const HealthConnect = registerPlugin<HealthConnectPlugin>('HealthConnect')
