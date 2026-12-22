import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

function Boom({ message }: { message: string }): never {
  throw new Error(message)
}
beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => vi.restoreAllMocks())

it.each([
  'Failed to fetch dynamically imported module: https://x/assets/a.js',
  'error loading dynamically imported module: https://x/assets/a.js',
  'Importing a module script failed.',
])('offers a reload when a screen did not arrive: %s', (message) => {
  render(
    <ErrorBoundary>
      <Boom message={message} />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
})

it('offers another try for any other error', () => {
  render(
    <ErrorBoundary>
      <Boom message="x is undefined" />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})
