import { ChevronRight, HeartPulse, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useRegistry } from '@/app/registry'
import { Card, CardHeader } from '@/ui/Card'

/** One line under each link, keyed by feature id. */
const BLURB: Record<string, string> = {
  tasks: 'Things to do',
  money: 'Spending and budget',
  journal: 'Notes about your days',
  weight: 'Log, chart and import',
  cycle: 'Periods and gentle estimates',
}

interface LinkItem {
  key: string
  to: string
  label: string
  blurb: string
  icon: LucideIcon
}

/** Pages that no longer have a tab. Health now lives inside Trends. */
const EXTRA: LinkItem[] = [
  {
    key: 'health',
    to: '/health',
    label: 'Health',
    blurb: 'Mood and sleep in Trends',
    icon: HeartPulse,
  },
]

/** Your logs: the pages that are not tabs. */
export function LinksSection() {
  // Filtered by settings, so Cycle only appears when the cycle tracker is on.
  const registry = useRegistry()
  const items: LinkItem[] = [
    ...registry.meLinks.map((n) => ({
      key: n.id,
      to: n.path,
      label: n.label,
      blurb: BLURB[n.id] ?? '',
      icon: n.icon,
    })),
    ...EXTRA,
  ]
  return (
    <Card>
      <CardHeader title="Your logs" />
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((it) => (
          <li key={it.key}>
            <Link
              to={it.to}
              className="flex min-h-14 items-center gap-3 rounded-md border border-line bg-surface-2/40 px-3 transition-[background-color,scale] hover:bg-surface-2 active:scale-[0.98]"
            >
              <it.icon aria-hidden="true" className="size-5 shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{it.label}</span>
                {it.blurb && <span className="block text-sm text-ink-muted">{it.blurb}</span>}
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
