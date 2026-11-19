import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Sheet } from './Sheet'

describe('Sheet', () => {
  it('renders a labelled dialog when open', () => {
    render(
      <Sheet open onOpenChange={() => {}} title="Quick add" description="Pick one">
        <p>body</p>
      </Sheet>,
    )
    expect(screen.getByRole('dialog', { name: 'Quick add' })).toBeInTheDocument()
    expect(screen.getByText('body')).toBeInTheDocument()
  })
  it('renders nothing when closed', () => {
    render(
      <Sheet open={false} onOpenChange={() => {}} title="Quick add">
        <p>body</p>
      </Sheet>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('closes on Escape and on the close button', async () => {
    const onOpenChange = vi.fn()
    render(
      <Sheet open onOpenChange={onOpenChange} title="Quick add">
        <p>body</p>
      </Sheet>,
    )
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    onOpenChange.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
