import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './markdown'
import { SafeMarkdown } from './SafeMarkdown'

describe('SafeMarkdown', () => {
  it('renders basic markdown', () => {
    const { container } = render(
      <SafeMarkdown source={'# Title\n\nSome **bold** text\n\n- one\n- two'} />,
    )
    expect(container.querySelector('h1')).toHaveTextContent('Title')
    expect(container.querySelector('strong')).toHaveTextContent('bold')
    expect(container.querySelectorAll('li')).toHaveLength(2)
  })

  it('strips script tags', () => {
    const html = renderMarkdown('hi <script>alert(1)</script> there')
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toContain('alert(1)')
  })

  it('strips inline event handlers', () => {
    const html = renderMarkdown(
      '<img src=x onerror="alert(1)"> <a href="#" onclick="alert(2)">x</a>',
    )
    expect(html).not.toMatch(/onerror|onclick/i)
  })

  it('removes javascript: URLs', () => {
    const html = renderMarkdown('[click](javascript:alert(1))')
    expect(html).not.toMatch(/javascript:/i)
  })

  it('drops iframes, styles and images', () => {
    const html = renderMarkdown(
      '<iframe src="https://evil.test"></iframe><style>a{}</style>![x](https://t.test/p.png)',
    )
    expect(html).not.toMatch(/<iframe|<style|<img/i)
  })

  it('opens links safely in a new tab', () => {
    const { container } = render(<SafeMarkdown source="[site](https://example.com)" />)
    const a = container.querySelector('a')
    expect(a).toHaveAttribute('href', 'https://example.com')
    expect(a).toHaveAttribute('target', '_blank')
    expect(a).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it.each([
    ['video poster', '<video poster="https://t.test/p.png"></video>'],
    ['audio src', '<audio src="https://t.test/a.mp3"></audio>'],
    ['svg image href', '<svg><image href="https://t.test/p.png"/></svg>'],
    ['picture srcset', '<picture><source srcset="https://t.test/p.png"><b>x</b></picture>'],
    ['track src', '<video><track src="https://t.test/t.vtt"></video>'],
    ['math', '<math><mi>x</mi></math>'],
    ['embed', '<embed src="https://t.test/x">'],
    ['object', '<object data="https://t.test/x"></object>'],
    ['style attribute', '<p style="background:url(https://t.test/p.png)">x</p>'],
  ])('leaves no remote-loading markup for %s', (_name, src) => {
    const html = renderMarkdown(src)
    expect(html).not.toMatch(/<(video|audio|svg|image|picture|source|track|math|embed|object)\b/i)
    expect(html).not.toMatch(/\b(src|srcset|poster|style|data)\s*=/i)
    expect(html).not.toContain('t.test')
  })
})
