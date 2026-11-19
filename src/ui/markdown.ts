import { marked } from 'marked'
import DOMPurify from 'dompurify'

// Links open in a new tab without leaking window.opener.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('href')) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
})

/** Markdown to sanitised HTML string. Prefer <SafeMarkdown> in components. */
export function renderMarkdown(source: string): string {
  const html = marked.parse(source, { async: false, gfm: true, breaks: true })
  // Anything that makes the browser fetch a URL by itself (tracking pixels) is removed, not just
  // images: media, svg, picture/source and srcset/poster/src attributes all count.
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['target'],
    FORBID_TAGS: [
      'img',
      'picture',
      'source',
      'video',
      'audio',
      'track',
      'style',
      'form',
      'input',
      'button',
      'svg',
      'math',
      'iframe',
      'object',
      'embed',
    ],
    FORBID_ATTR: ['style', 'srcset', 'poster', 'src'],
  })
}
