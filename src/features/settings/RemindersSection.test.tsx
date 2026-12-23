import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { RemindersSection } from './RemindersSection'

it('says reminders live in the Android app and shows no controls', () => {
  render(<RemindersSection />)
  expect(screen.getByText(/available in the Android app/i)).toBeInTheDocument()
  expect(screen.queryByRole('switch')).not.toBeInTheDocument()
})
