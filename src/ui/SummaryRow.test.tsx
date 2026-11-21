import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Moon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { SummaryRow } from './SummaryRow'

describe('SummaryRow', () => {
  it('shows label, value, sub line and the action', () => {
    render(
      <SummaryRow
        icon={Moon}
        label="Sleep"
        value="7 h 20 m"
        sub="Last night"
        action={<button type="button">Edit</button>}
      />,
    )
    expect(screen.getByText('Sleep')).toBeInTheDocument()
    expect(screen.getByText('7 h 20 m')).toBeInTheDocument()
    expect(screen.getByText('Last night')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('makes the body one tap target when onClick is given', async () => {
    const onClick = vi.fn()
    render(<SummaryRow label="Journal" value="Write about today" onClick={onClick} />)
    await userEvent.click(screen.getByRole('button', { name: /Journal/ }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('keeps long values whole so they wrap', () => {
    const long = 'A very long journal line that must never be cut off mid-way on narrow phones'
    render(<SummaryRow label="Journal" value={long} />)
    expect(screen.getByText(long)).toHaveClass('break-words')
  })
})
