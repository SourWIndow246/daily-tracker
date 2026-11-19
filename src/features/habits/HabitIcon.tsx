import { Repeat } from 'lucide-react'
import { HABIT_ICONS } from './icons'

/** Renders a habit's icon; unknown names (e.g. synced from a newer version) fall back to Repeat. */
export function HabitIcon({ name, className }: { name: string; className?: string }) {
  const Icon = HABIT_ICONS[name] ?? Repeat
  return <Icon aria-hidden="true" className={className} />
}
