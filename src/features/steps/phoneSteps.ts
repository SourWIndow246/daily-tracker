import { Capacitor, registerPlugin } from '@capacitor/core'
import { useSyncExternalStore } from 'react'
import { saveMeasuredSteps } from './saveMeasuredSteps'

interface PhoneStepStatus {
  available: boolean
  enabled: boolean
  pending: Record<string, number>
}
export const phoneSteps = registerPlugin<{
  status(): Promise<PhoneStepStatus>
  start(): Promise<void>
  stop(): Promise<void>
  clear(): Promise<void>
  acknowledge(row: { day: string; steps: number }): Promise<void>
}>('PhoneSteps')

type TrackingStatus = Pick<PhoneStepStatus, 'available' | 'enabled'> | 'error'
let trackingStatus: TrackingStatus | undefined
const listeners = new Set<() => void>()

function setTrackingStatus(value: TrackingStatus) {
  if (value === trackingStatus) return
  if (
    typeof value === 'object' &&
    typeof trackingStatus === 'object' &&
    value.available === trackingStatus.available &&
    value.enabled === trackingStatus.enabled
  )
    return
  trackingStatus = value
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const snapshot = () => trackingStatus
export const usePhoneStepStatus = () => useSyncExternalStore(subscribe, snapshot, snapshot)

export const supportsPhoneSteps = () => Capacitor.isPluginAvailable('PhoneSteps')

let pendingImport: Promise<void> | undefined
let clearing = false

export function importPhoneSteps() {
  if (clearing || !supportsPhoneSteps()) return
  pendingImport ??= drain().finally(() => {
    pendingImport = undefined
  })
  return pendingImport
}

async function drain() {
  const status = await phoneSteps.status().catch((error: unknown) => {
    setTrackingStatus('error')
    throw error
  })
  setTrackingStatus({ available: status.available, enabled: status.enabled })
  for (const [day, steps] of Object.entries(status.pending)) {
    await saveMeasuredSteps({ date: day, steps, source: 'phone-sensor' })
    await phoneSteps.acknowledge({ day, steps })
  }
}

export async function refreshPhoneSteps() {
  // Finish reading any snapshot that was started before changing tracking, then read again.
  await pendingImport?.catch(() => undefined)
  await importPhoneSteps()
}

export async function withPhoneStepsCleared(wipe: () => Promise<void>) {
  if (!supportsPhoneSteps()) return wipe()
  clearing = true
  try {
    await pendingImport?.catch(() => undefined)
    await phoneSteps.clear()
    await wipe()
  } finally {
    clearing = false
    void importPhoneSteps()?.catch(() => undefined)
  }
}
