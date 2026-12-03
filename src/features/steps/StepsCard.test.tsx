import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { StepsCard } from './StepsCard'
import { resetStepsCardIntro } from './steps.intro'
import { formatSteps, stepsSub } from './steps.logic'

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
})
