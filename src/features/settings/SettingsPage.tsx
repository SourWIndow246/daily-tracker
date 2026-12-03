import type { ReactNode } from 'react'
import { ChevronRight, HeartPulse, UserRound, type LucideIcon } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router'
import { useRegistry } from '@/app/registry'
import { isNative } from '@/core/platform'
import { useSettings } from '@/core/settings'
import { useSyncSession } from '@/core/sync'
import { PageHeader } from '@/ui/PageHeader'
import { usePhoneStepStatus } from '@/features/steps/phoneSteps'
import { COLOR_NAMES, sectionPath, sectionsFor, type SectionId } from './sections'

const rowClass =
  'flex min-h-14 items-center gap-3 px-4 py-2 transition-[background-color,scale] hover:bg-surface-2 active:bg-surface-2'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="px-1 text-sm font-semibold text-ink-muted">{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-1">
        {children}
      </ul>
    </section>
  )
}

function Row({
  to,
  icon: Icon,
  label,
  value,
}: {
  to: string
  icon: LucideIcon
  label: string
  value?: string
}) {
  return (
    <li>
      <Link to={to} className={rowClass}>
        <Icon aria-hidden="true" className="size-5 shrink-0 text-accent" />
        <span className="min-w-0 flex-1 font-medium">{label}</span>
        {value && (
          <span className="max-w-[55%] text-right text-sm text-ink-muted [overflow-wrap:anywhere]">
            {value}
          </span>
        )}
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
      </Link>
    </li>
  )
}

/** "Me": a profile header, links to your other logs, then one row per settings page. */
export function SettingsPage() {
  const { hash } = useLocation()
  const registry = useRegistry()
  const settings = useSettings()
  const { configured, user } = useSyncSession()
  const phone = usePhoneStepStatus()

  // The island's "Show weather" chip used to link to a section of this page.
  if (hash === '#weather') return <Navigate to={sectionPath('weather')} replace />

  const name = settings.name.trim()
  const status = user ? `Synced as ${user.email ?? 'your account'}` : 'On this device'
  const enabledReminders = settings.reminders.filter((r) => r.enabled).length

  const values: Partial<Record<SectionId, string>> = {
    profile: settings.gender ? undefined : 'Not set',
    appearance: `${settings.theme[0]?.toUpperCase()}${settings.theme.slice(1)}, ${COLOR_NAMES[settings.accent]}`,
    goals:
      typeof phone === 'object' && phone.available
        ? 'Phone steps'
        : `${settings.waterGoal} glasses`,
    reminders: isNative()
      ? enabledReminders > 0
        ? `${enabledReminders} on`
        : 'Off'
      : 'Android app',
    healthConnect: settings.healthConnect.enabled ? 'On' : 'Off',
    weather: settings.weatherLocation ? settings.weatherLocation.name : 'Off',
    lock: settings.appLock ? 'On' : 'Off',
    sync: user ? (user.email ?? 'Signed in') : configured ? 'Signed out' : 'This device only',
  }

  const logs = [
    ...registry.meLinks.map((n) => ({ key: n.id, to: n.path, label: n.label, icon: n.icon })),
    { key: 'health', to: '/health', label: 'Health', icon: HeartPulse },
  ]

  return (
    <>
      <PageHeader title="Me" />
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <Link
          to={sectionPath('profile')}
          className="flex min-h-16 items-center gap-3 rounded-lg border border-line bg-surface p-4 shadow-1 transition-[background-color,scale] hover:bg-surface-2 active:scale-[0.99]"
        >
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-xl font-semibold text-accent-ink"
          >
            {name ? [...name][0]?.toUpperCase() : <UserRound className="size-6" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold leading-snug [overflow-wrap:anywhere]">
              {name || 'Add your name'}
            </span>
            <span className="block text-sm text-ink-muted [overflow-wrap:anywhere]">{status}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
        </Link>

        <Group title="Your logs">
          {logs.map((l) => (
            <Row key={l.key} to={l.to} icon={l.icon} label={l.label} />
          ))}
        </Group>

        <Group title="Settings">
          {sectionsFor(isNative()).map((s) => (
            <Row
              key={s.id}
              to={sectionPath(s.id)}
              icon={s.icon}
              label={s.label}
              value={values[s.id]}
            />
          ))}
        </Group>
      </div>
    </>
  )
}
