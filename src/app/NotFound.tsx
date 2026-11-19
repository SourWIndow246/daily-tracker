import { Link } from 'react-router'
import { PageHeader } from '@/ui/PageHeader'

export function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <p className="mb-4 text-ink-muted">That page does not exist.</p>
      <Link
        to="/"
        className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-2"
      >
        Back to Today
      </Link>
    </>
  )
}
