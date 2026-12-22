import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { isNative } from '@/core/platform'
import { AboutSection } from './AboutSection'
import { AccountSection } from './AccountSection'
import { AppearanceSection } from './AppearanceSection'
import { DataSection } from './DataSection'
import { GoalsSection } from './GoalsSection'
import { LockSection } from './LockSection'
import { HealthConnectSection } from '@/features/healthConnect/HealthConnectSection'
import { ProfileSection } from './ProfileSection'
import { RemindersSection } from './RemindersSection'
import { WeatherSection } from './WeatherSection'
import { findSection, type SectionId } from './sections'

const BODY: Record<SectionId, () => ReactNode> = {
  profile: () => <ProfileSection />,
  appearance: () => <AppearanceSection />,
  goals: () => <GoalsSection />,
  reminders: () => <RemindersSection />,
  healthConnect: () => <HealthConnectSection />,
  weather: () => <WeatherSection />,
  lock: () => <LockSection />,
  sync: () => <AccountSection />,
  data: () => <DataSection />,
  about: () => <AboutSection />,
}

/** One settings screen at /settings/:section: a back link, the page title, then its controls. */
export function SettingsSubPage() {
  const { section } = useParams()
  const info = findSection(section, isNative())
  const heading = useRef<HTMLHeadingElement>(null)
  // Screen readers land on the new page's title, as with any navigation.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [section])
  if (!info) return <Navigate to="/settings" replace />
  return (
    <>
      <header className="mb-4">
        <Link
          to="/settings"
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm font-medium text-accent transition-[background-color,scale] duration-150 hover:bg-surface-2 active:scale-[0.98]"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
          Back to Me
        </Link>
        <h1 ref={heading} tabIndex={-1} className="text-3xl leading-tight outline-none">
          {info.label}
        </h1>
      </header>
      <div className="mx-auto flex max-w-2xl flex-col gap-4">{BODY[info.id]()}</div>
    </>
  )
}
