import { PageHeader } from '@/ui/PageHeader'

/** Stand-in page used by stub feature modules until their agent replaces them. */
export function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="text-ink-muted">This section is coming soon.</p>
    </>
  )
}
