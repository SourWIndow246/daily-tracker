import { useMemo } from 'react'
import { cn } from './cn'
import { renderMarkdown } from './markdown'

/**
 * The one sanctioned use of dangerouslySetInnerHTML in the app (journal entries).
 * Output always passes through DOMPurify: no scripts, no on* handlers, no javascript: URLs.
 */
export function SafeMarkdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source])
  return <div className={cn('markdown', className)} dangerouslySetInnerHTML={{ __html: html }} />
}
