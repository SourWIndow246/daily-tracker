import { Link } from 'react-router'
import { HeartPulse } from 'lucide-react'
import { EmptyState } from '@/ui/EmptyState'

/** Shown at /cycle while the tracker is switched off: a friendly pointer, not a 404. */
export function CycleOff() {
  return (
    <EmptyState
      icon={HeartPulse}
      title="Cycle tracker is off"
      description="Nothing is shown here while it is off. You can turn it on whenever you like."
      action={
        <Link
          to="/settings/profile"
          className="inline-flex min-h-11 items-center text-accent underline underline-offset-2"
        >
          Turn it on in Me
        </Link>
      }
    />
  )
}
