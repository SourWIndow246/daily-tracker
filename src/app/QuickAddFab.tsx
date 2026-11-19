import { useEffect, useState } from 'react'
import { ArrowLeft, Plus, PlusCircle } from 'lucide-react'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { Sheet } from '@/ui/Sheet'
import type { FeatureModule } from './feature'
import { useSelectedDate } from './selectedDate'

type QuickAction = NonNullable<FeatureModule['quickAdd']>[number]

/** Floating "+" that opens a sheet of quick-add actions. Ctrl/Cmd+K toggles it. */
export function QuickAddFab({ actions }: { actions: readonly QuickAction[] }) {
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const { date } = useSelectedDate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const close = () => {
    setOpen(false)
    setActiveId(null)
  }
  const active = actions.find((a) => a.id === activeId)

  return (
    <>
      <button
        type="button"
        aria-label="Quick add"
        title="Quick add (Ctrl+K)"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink transition-transform active:scale-95 lg:right-8 lg:bottom-8"
      >
        <Plus aria-hidden="true" className="size-6" />
      </button>
      <Sheet open={open} onOpenChange={(o) => (o ? setOpen(true) : close())} title="Quick add">
        {active ? (
          <div className="flex flex-col gap-3">
            <Button variant="ghost" className="self-start" onClick={() => setActiveId(null)}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back
            </Button>
            <active.Component date={date} onDone={close} />
          </div>
        ) : actions.length === 0 ? (
          <EmptyState
            icon={PlusCircle}
            title="Nothing to add yet"
            description="Quick actions appear here as features are set up."
          />
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {actions.map((a) => (
              <li key={a.id}>
                <Button
                  variant="secondary"
                  block
                  className="min-h-16 flex-col"
                  onClick={() => setActiveId(a.id)}
                >
                  <a.icon aria-hidden="true" className="size-5" />
                  {a.label}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </>
  )
}
