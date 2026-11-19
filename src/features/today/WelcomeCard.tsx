import { LinkButton } from '@/features/habits/LinkButton'
import { Card } from '@/ui/Card'

export function WelcomeCard({ hasName }: { hasName: boolean }) {
  return (
    <Card className="mb-4">
      <h2 className="text-xl">Welcome</h2>
      <p className="mt-1 max-w-prose text-ink-muted">
        This is your day at a glance. Add a habit to get started, then log mood, sleep and water as
        you go. Everything stays on this device.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <LinkButton to="/habits/new">Add your first habit</LinkButton>
        {!hasName && (
          <LinkButton to="/settings" variant="secondary">
            Set your name
          </LinkButton>
        )}
      </div>
    </Card>
  )
}
