import { Children, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { CAN_ANIMATE, DURATION, EASE_OUT, RISE } from '@/ui/motionTokens'
import { PageHeader } from '@/ui/PageHeader'
import { AboutSection } from './AboutSection'
import { AccountSection } from './AccountSection'
import { DataSection } from './DataSection'
import { LinksSection } from './LinksSection'
import { PreferencesSection } from './PreferencesSection'
import { RemindersSection } from './RemindersSection'
import { WeatherSection } from './WeatherSection'

const STAGGER = 0.024

/** Each section eases in a beat after the one above it. Plain wrappers when animation is off. */
function Staggered({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((child, i) =>
    CAN_ANIMATE ? (
      <motion.div
        key={i}
        initial={{ opacity: 0, y: RISE }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.base, ease: EASE_OUT, delay: i * STAGGER }}
      >
        {child}
      </motion.div>
    ) : (
      <div key={i}>{child}</div>
    ),
  )
}

/** "Me": account and sync first, then reminders, your other pages, preferences, data, about. */
export function SettingsPage() {
  return (
    <>
      <PageHeader title="Me" subtitle="Your account, reminders and settings." />
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <Staggered>
          <AccountSection />
          <RemindersSection />
          <LinksSection />
          <PreferencesSection />
          <WeatherSection />
          <DataSection />
          <AboutSection />
        </Staggered>
      </div>
    </>
  )
}
