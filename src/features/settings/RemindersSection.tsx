import { Card, CardHeader } from '@/ui/Card'

/** Reminders come from the Android app; here is only where to find them. */
export function RemindersSection() {
  return (
    <Card>
      <CardHeader title="Reminders" />
      <p className="text-ink-muted">
        Daily reminders are available in the Android app. They run on your phone, so nothing here
        needs an account.
      </p>
    </Card>
  )
}
