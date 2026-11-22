import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { OnThisDayLine, OnThisDaySection } from './OnThisDay'

beforeEach(async () => {
  await db.journal.clear()
})

const LONG = `# A long day\n\n${'This is a whole sentence that must never be cut short. '.repeat(20)}The end.`

describe('On this day', () => {
  it('renders nothing when there is no match', async () => {
    await create('journal', { date: '2026-11-20', body: 'Not a match' })
    const { container } = render(<OnThisDaySection date="2026-11-22" />)
    await new Promise((r) => setTimeout(r, 100))
    expect(container).toBeEmptyDOMElement()
    const line = render(<OnThisDayLine date="2026-11-22" />)
    expect(line.container).toBeEmptyDOMElement()
  })

  it('lists matches and shows the whole entry, never a clipped one', async () => {
    await create('journal', { date: '2026-10-22', body: LONG })
    await create('journal', { date: '2025-11-22', body: 'A year ago I **wrote** this.' })
    render(<OnThisDaySection date="2026-11-22" />)
    expect(await screen.findByRole('heading', { name: 'On this day' })).toBeInTheDocument()
    const month = await screen.findByRole('button', { name: /A month ago/ })
    expect(screen.getByRole('button', { name: /A year ago/ })).toBeInTheDocument()
    expect(screen.queryByText(/The end\./)).not.toBeInTheDocument()
    await userEvent.click(month)
    expect(await screen.findByText(/The end\./)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('…')
    await userEvent.click(screen.getByRole('button', { name: /A year ago/ }))
    expect(screen.getByText('wrote').tagName).toBe('STRONG')
  })

  it('matches Mar 31 to the last day of February', async () => {
    await create('journal', { date: '2026-02-28', body: 'Short month' })
    render(<OnThisDayLine date="2026-03-31" />)
    expect(await screen.findByRole('button', { name: /A month ago/ })).toBeInTheDocument()
  })
})
