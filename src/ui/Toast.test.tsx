import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, useToast } from './Toast'

function Trigger({ onAction }: { onAction?: () => void }) {
  const { toast } = useToast()
  return (
    <>
      <button type="button" onClick={() => toast('Saved')}>
        plain
      </button>
      <button
        type="button"
        onClick={() =>
          toast({
            message: 'Update ready',
            action: { label: 'Reload', onClick: onAction ?? (() => {}) },
          })
        }
      >
        action
      </button>
      <button type="button" onClick={() => toast({ message: 'Oops', tone: 'error' })}>
        error
      </button>
    </>
  )
}

afterEach(() => vi.useRealTimers())

describe('Toast', () => {
  it('announces messages in a polite live region', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('plain'))
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  })
  it('auto-dismisses', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('plain'))
    expect(screen.getByText('Saved')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(4100)
    })
    expect(screen.queryByText('Saved')).toBeNull()
  })
  it('runs the action and dismisses', async () => {
    const onAction = vi.fn()
    render(
      <ToastProvider>
        <Trigger onAction={onAction} />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('action'))
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Update ready')).toBeNull()
  })
  it('marks errors as alerts', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('error'))
    expect(screen.getByRole('alert')).toHaveTextContent('Oops')
  })
  it('throws a clear error outside the provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Trigger />)).toThrow(/ToastProvider/)
    spy.mockRestore()
  })
  it('keeps at most two toasts visible', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('plain'))
    await userEvent.click(screen.getByText('action'))
    await userEvent.click(screen.getByText('error'))
    expect(screen.queryByText('Saved')).toBeNull()
    expect(screen.getByText('Update ready')).toBeInTheDocument()
    expect(screen.getByText('Oops')).toBeInTheDocument()
  })
  it('renders errors in their own alert container, outside the status region', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('error'))
    await userEvent.click(screen.getByText('plain'))
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Oops')
    expect(alert).not.toContainElement(screen.getByText('Saved'))
    expect(screen.getByRole('status')).not.toHaveTextContent('Oops')
    expect(screen.getByRole('status')).not.toContainElement(alert)
  })
  it('pauses auto-dismiss while hovered and resumes after', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('plain'))
    const card = screen.getByText('Saved').parentElement as HTMLElement
    await userEvent.hover(card)
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(screen.getByText('Saved')).toBeInTheDocument()
    await userEvent.unhover(card)
    act(() => {
      vi.advanceTimersByTime(4100)
    })
    expect(screen.queryByText('Saved')).toBeNull()
  })
  it('pauses while focus is inside the toast', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('action'))
    act(() => screen.getByRole('button', { name: 'Reload' }).focus())
    act(() => {
      vi.advanceTimersByTime(30000)
    })
    expect(screen.getByText('Update ready')).toBeInTheDocument()
  })
  it('keeps action toasts for at least 10 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    await userEvent.click(screen.getByText('action'))
    act(() => {
      vi.advanceTimersByTime(9000)
    })
    expect(screen.getByText('Update ready')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(screen.queryByText('Update ready')).toBeNull()
  })
})
