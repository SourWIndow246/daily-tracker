import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Plus } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { IconButton } from './IconButton'

describe('Button', () => {
  it('loading sets aria-busy, shows a spinner and ignores clicks', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    )
    const b = screen.getByRole('button')
    expect(b).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByTestId('button-spinner')).toBeInTheDocument()
    expect(b).toHaveTextContent('Save')
    await userEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })
  it('defaults to type=button and fires onClick', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save</Button>)
    const btn = screen.getByRole('button', { name: 'Save' })
    expect(btn).toHaveAttribute('type', 'button')
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
  it('does not fire when disabled', async () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('IconButton', () => {
  it('is named by its label and hides the icon from assistive tech', async () => {
    const onClick = vi.fn()
    render(<IconButton icon={Plus} label="Add water" onClick={onClick} />)
    const btn = screen.getByRole('button', { name: 'Add water' })
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
