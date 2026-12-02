import { Capacitor, registerPlugin } from '@capacitor/core'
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

let pendingImport: Promise<void> | undefined
let clearing = false

export function importPhoneSteps() {
  if (clearing || !Capacitor.isPluginAvailable('PhoneSteps')) return
  pendingImport ??= drain().finally(() => {
    pendingImport = undefined
  })
  return pendingImport
}

async function drain() {
  const { pending } = await phoneSteps.status()
  for (const [day, steps] of Object.entries(pending)) {
    await saveMeasuredSteps({ date: day, steps, source: 'phone-sensor' })
    await phoneSteps.acknowledge({ day, steps })
  }
}

export async function clearPhoneSteps() {
  if (!Capacitor.isPluginAvailable('PhoneSteps')) return
  clearing = true
  try {
    await pendingImport?.catch(() => undefined)
    await phoneSteps.clear()
  } finally {
    clearing = false
  }
}
