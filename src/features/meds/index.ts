import { createElement, lazy, Suspense } from 'react'
import { Pill } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create, update } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Skeleton } from '@/ui/Skeleton'
import { MedsWidget } from './MedsWidget'
import { dosesFor, formatTime, nextDose } from './meds.logic'

const MedsPage = lazy(() => import('./MedsPage').then((m) => ({ default: m.MedsPage })))

/** Quick action: mark the earliest dose still to take on the chosen day as taken. */
async function logNextDose(date: DateKey): Promise<string> {
  const [meds, logs] = await Promise.all([
    db.medications.filter((r) => r.deletedAt === null).toArray(),
    db.medLogs.filter((r) => r.deletedAt === null).toArray(),
  ])
  meds.sort((a, b) => a.order - b.order)
  const dose = nextDose(dosesFor(meds, logs, date, todayKey(), 0))
  if (!dose) return meds.some((m) => !m.archived) ? 'All doses taken' : 'Add a medicine first'
  const existing = logs.filter(
    (l) => l.medicationId === dose.med.id && l.date === date && l.slot === dose.slot,
  )
  if (existing.length === 0) {
    await create('medLogs', { medicationId: dose.med.id, date, slot: dose.slot, taken: true })
  } else {
    await Promise.all(existing.map((l) => update('medLogs', l.id, { taken: true })))
  }
  return `Logged ${dose.med.name} at ${formatTime(dose.time)}`
}

export const module: FeatureModule = {
  id: 'meds',
  routes: [
    {
      path: '/meds',
      element: createElement(
        Suspense,
        { fallback: createElement(Skeleton, { className: 'h-64 w-full' }) },
        createElement(MedsPage),
      ),
    },
  ],
  nav: { label: 'Medicines', icon: Pill, path: '/meds', order: 6.7 },
  todayWidgets: [{ id: 'meds-today', order: 16, size: 'md', Component: MedsWidget }],
  quickAdd: [{ id: 'meds-log', label: 'Log a dose', icon: Pill, run: logNextDose }],
}
