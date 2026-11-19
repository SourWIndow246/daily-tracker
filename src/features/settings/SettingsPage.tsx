import { PageHeader } from '@/ui/PageHeader'
import { AboutSection } from './AboutSection'
import { AccountSection } from './AccountSection'
import { DataSection } from './DataSection'
import { PreferencesSection } from './PreferencesSection'
import { RemindersSection } from './RemindersSection'

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Make it yours, and keep your data safe." />
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <PreferencesSection />
        <RemindersSection />
        <AccountSection />
        <DataSection />
        <AboutSection />
      </div>
    </>
  )
}
