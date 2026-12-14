import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StreakCelebration } from './StreakCelebration'

const mocks = vi.hoisted(() => ({ attempts: 0, rendered: vi.fn() }))
vi.mock('./StreakMedal', () => {
  mocks.attempts += 1
  if (mocks.attempts === 1) throw new Error('chunk load failed')
  return {
    default: () => {
      mocks.rendered()
      return null
    },
  }
})

const anchor = document.createElement('span')

describe('StreakCelebration chunk loading', () => {
  it('retries the medal chunk on the next milestone after a failed load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const first = vi.fn()
    render(<StreakCelebration anchor={anchor} label="30" onDone={first} />)
    await vi.waitFor(() => expect(first).toHaveBeenCalled())
    expect(mocks.rendered).not.toHaveBeenCalled()

    const second = vi.fn()
    render(<StreakCelebration anchor={anchor} label="100" onDone={second} />)
    await vi.waitFor(() => expect(mocks.rendered).toHaveBeenCalled())
  })
})
