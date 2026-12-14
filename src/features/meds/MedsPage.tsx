import { useState } from 'react'
import { ArrowDown, ArrowUp, Pill, Plus, Undo2 } from 'lucide-react'
import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { update } from '@/core/repo'
import type { Medication } from '@/core/types'
import { useMinuteClock } from '@/features/today/useMinuteClock'
import { AnimatedList } from '@/ui/AnimatedList'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { MedCard } from './MedCard'
import { MedForm } from './MedForm'
import { MedSheet } from './MedSheet'
import { addMed, moveMed, useMedLogs, useMeds } from './meds.data'
import { adherenceStrip, dayOf } from './meds.logic'

export function MedsPage() {
  const meds = useMeds()
  const logs = useMedLogs()
  const { now } = useMinuteClock()
  const [target, setTarget] = useState<Medication | 'new' | null>(null)
  const [editOrder, setEditOrder] = useState(false)

  if (!meds || !logs) {
    return (
      <>
        <PageHeader title="Medicines" />
        <Skeleton className="h-40 w-full" />
      </>
    )
  }

  const today = todayKey()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const active = meds.filter((m) => !m.archived)
  const archived = meds.filter((m) => m.archived)

  return (
    <>
      <PageHeader
        title="Medicines"
        subtitle="Doses to take each day"
        action={
          meds.length > 0 ? (
            <Button onClick={() => setTarget('new')}>
              <Plus aria-hidden="true" className="size-4" />
              Add medicine
            </Button>
          ) : undefined
        }
      />
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={Pill}
            title="Keep track of your doses"
            description="Add a medicine or supplement and the times you take it. Tick each dose off on Today and see how steady you have been."
            className="pb-4"
          />
          <div className="mx-auto max-w-sm pb-4">
            <MedForm
              submitLabel="Add medicine"
              suggestions
              onSubmit={async (input) => {
                await addMed(input, meds)
                haptics.success()
              }}
            />
          </div>
        </Card>
      ) : (
        <>
          {active.length > 1 && (
            <div className="mb-3 flex justify-end">
              <Button
                variant={editOrder ? 'primary' : 'secondary'}
                aria-pressed={editOrder}
                onClick={() => setEditOrder((v) => !v)}
              >
                {editOrder ? 'Done' : 'Edit order'}
              </Button>
            </div>
          )}
          {editOrder ? (
            <ul className="flex flex-col gap-2" aria-label="Medicines order">
              {active.map((m, i) => (
                <li
                  key={m.id}
                  className="shadow-1 flex min-h-14 items-center gap-1 rounded-lg border border-line bg-surface py-1 pr-1 pl-4"
                >
                  <span className="min-w-0 flex-1 font-medium break-words">{m.name}</span>
                  <IconButton
                    icon={ArrowUp}
                    label={`Move ${m.name} up`}
                    disabled={i === 0}
                    onClick={() => void moveMed(active, i, -1)}
                  />
                  <IconButton
                    icon={ArrowDown}
                    label={`Move ${m.name} down`}
                    disabled={i === active.length - 1}
                    onClick={() => void moveMed(active, i, 1)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <AnimatedList
              className="flex flex-col gap-3"
              items={active}
              getKey={(m) => m.id}
              renderItem={(m) => (
                <MedCard
                  med={m}
                  strip={adherenceStrip(m, logs, today, nowMinutes, dayOf(m.createdAt))}
                  onEdit={() => setTarget(m)}
                />
              )}
            />
          )}
        </>
      )}

      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-ink-muted">
            {`Archived (${archived.length})`}
          </summary>
          <AnimatedList
            className="mt-2 flex flex-col gap-2"
            itemClassName="flex items-center gap-2 rounded-lg border border-line bg-surface p-2 pl-3"
            items={archived}
            getKey={(m) => m.id}
            renderItem={(m) => (
              <>
                <span className="min-w-0 flex-1 font-medium break-words">{m.name}</span>
                <Button
                  variant="secondary"
                  aria-label={`Restore ${m.name}`}
                  onClick={() => void update('medications', m.id, { archived: false })}
                >
                  <Undo2 aria-hidden="true" className="size-4" />
                  Restore
                </Button>
              </>
            )}
          />
        </details>
      )}

      <MedSheet target={target} meds={meds} logs={logs} onClose={() => setTarget(null)} />
    </>
  )
}
