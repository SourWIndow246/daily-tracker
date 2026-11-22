import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { StepsCard } from './StepsCard'
import { resetStepsCardIntro } from './steps.intro'
import { formatSteps, stepsCardOffered, stepsSub } from './steps.logic'

beforeEach(() => resetStepsCardIntro())

describe('StepsCard', () => {
  it('shows the count and what is left', () => {
    render(<StepsCard steps={6420} goal={10000} />)
    expect(screen.getByText('6,420')).toBeInTheDocument()
    expect(screen.getByText(/64% of 10,000/)).toBeInTheDocument()
  })
  it('says when the goal is reached and when nothing is recorded', () => {
    const { rerender } = render(<StepsCard steps={12000} goal={10000} />)
    expect(screen.getByText('Goal reached')).toBeInTheDocument()
    rerender(<StepsCard steps={null} goal={10000} />)
    expect(screen.getByText(/Nothing recorded/)).toBeInTheDocument()
  })
})

describe('steps.logic', () => {
  it('formats Indian grouping', () => {
    expect(formatSteps(102345)).toBe('1,02,345')
    expect(stepsSub(500, 10000)).toContain('9,500 to go')
  })
  it('offers the card on Android with steps on, or after a past sync', () => {
    const base = { enabled: false, steps: true, sleep: true, weight: true, lastSyncAt: null }
    expect(stepsCardOffered({ healthConnect: base }, true)).toBe(false)
    expect(stepsCardOffered({ healthConnect: { ...base, enabled: true } }, true)).toBe(true)
    expect(stepsCardOffered({ healthConnect: { ...base, enabled: true } }, false)).toBe(false)
    expect(stepsCardOffered({ healthConnect: { ...base, lastSyncAt: 5 } }, false)).toBe(true)
    const off = { ...base, enabled: true, steps: false }
    expect(stepsCardOffered({ healthConnect: off }, true)).toBe(false)
  })
})
