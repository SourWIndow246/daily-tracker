import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useScrollMemory } from './useScrollMemory'

function Shell() {
  useScrollMemory()
  const navigate = useNavigate()
  return (
    <>
      <Link to="/b">to b</Link>
      <Link to="/a?day=2" replace>
        other day
      </Link>
      <button type="button" onClick={() => void navigate(-1)}>
        back
      </button>
      <Routes>
        <Route path="*" element={null} />
      </Routes>
    </>
  )
}

const scroll = (y: number) =>
  act(() => {
    window.scrollTo(0, y)
    window.dispatchEvent(new Event('scroll'))
  })

beforeEach(() => {
  window.scrollTo = vi.fn((_x: number, y: number) => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  }) as unknown as typeof window.scrollTo
  render(
    <MemoryRouter initialEntries={['/a']}>
      <Shell />
    </MemoryRouter>,
  )
})
afterEach(() => window.scrollTo(0, 0))

it('opens a new screen at the top and returns to the old place on back', async () => {
  scroll(600)
  await userEvent.click(screen.getByRole('link', { name: 'to b' }))
  expect(window.scrollY).toBe(0)
  await userEvent.click(screen.getByRole('button', { name: 'back' }))
  expect(window.scrollY).toBe(600)
})

it('stays put when only the query string changes', async () => {
  scroll(300)
  await userEvent.click(screen.getByRole('link', { name: 'other day' }))
  expect(window.scrollY).toBe(300)
})
