import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  it('follows a held pointer, and lets go of one released elsewhere', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)
    const capture = vi.fn()
    HTMLElement.prototype.setPointerCapture = capture
    const onOpenChange = vi.fn()
    render(
      <Sheet open onOpenChange={onOpenChange} title="Quick add">
        <p>body</p>
      </Sheet>,
    )
    const header = screen.getByText('Quick add')
    const mouse = { pointerId: 1, isPrimary: true, button: 0 }
    fireEvent.pointerDown(header, { ...mouse, buttons: 1, clientY: 0 })
    // Released outside the header: it only sees the mouse come back with no button down.
    fireEvent.pointerMove(header, { ...mouse, buttons: 0, clientY: 200 })
    expect(capture).not.toHaveBeenCalled()

    fireEvent.pointerDown(header, { ...mouse, buttons: 1, clientY: 0 })
    fireEvent.pointerMove(header, { ...mouse, buttons: 1, clientY: 50 })
    fireEvent.pointerMove(header, { ...mouse, buttons: 1, clientY: 200 })
    fireEvent.pointerUp(header, { ...mouse, buttons: 0, clientY: 200 })
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })
  it('returns focus to the opener on close', async () => {
    function Host() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            opener
          </button>
          <Sheet open={open} onOpenChange={setOpen} title="T">
            <p>body</p>
          </Sheet>
        </>
      )
    }
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'opener' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: 'opener' })).toHaveFocus())
  })
  it('keeps its last content while closing, and follows changes while open', () => {
    const at = (open: boolean, body: string | null) => (
      <Sheet open={open} onOpenChange={() => {}} title={body ?? ''}>
        {body && <p>{body}</p>}
      </Sheet>
    )
    // jsdom reports no exit animation, so give the sheet one and the closing state can be seen.
    const style = document.createElement('style')
    style.textContent =
      ".sheet-content[data-state='open']{animation-name:in} .sheet-content[data-state='closed']{animation-name:out}"
    document.head.append(style)
    const { rerender } = render(at(true, 'first'))
    rerender(at(true, 'second'))
    expect(screen.getByRole('dialog', { name: 'second' })).toBeInTheDocument()
    rerender(at(false, null))
    const leaving = document.querySelector('.sheet-content')
    expect(leaving).toHaveTextContent('second')
    style.remove()
  })
  it('falls back to <main> when the opener is gone', async () => {
    function Host() {
      const [open, setOpen] = useState(false)
      const [show, setShow] = useState(true)
      return (
        <main>
          {show && (
            <button
              type="button"
              onClick={() => {
                setOpen(true)
                setShow(false)
              }}
            >
              opener
            </button>
          )}
          <Sheet open={open} onOpenChange={setOpen} title="T">
            <p>body</p>
          </Sheet>
        </main>
      )
    }
    render(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'opener' }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.querySelector('main')).toHaveFocus())
  })
})
