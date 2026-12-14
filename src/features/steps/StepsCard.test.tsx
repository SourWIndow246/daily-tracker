import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { StepsCard } from './StepsCard'
import { resetStepsCardIntro } from './steps.intro'
import { crossedGoal, formatSteps, stepsSub } from './steps.logic'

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

describe('crossedGoal', () => {
  it('fires only when a live count passes the goal from below', () => {
    expect(crossedGoal(9990, 10010, 10000)).toBe(true)
    expect(crossedGoal(9990, 10000, 10000)).toBe(true)
  })
  it('stays quiet on mount, load, already-done days and bad goals', () => {
    expect(crossedGoal(null, 12000, 10000)).toBe(false)
    expect(crossedGoal(0, 12000, 10000)).toBe(false)
    expect(crossedGoal(11000, 12000, 10000)).toBe(false)
    expect(crossedGoal(5000, 6000, 10000)).toBe(false)
    expect(crossedGoal(9000, null, 10000)).toBe(false)
    expect(crossedGoal(9000, 12000, 0)).toBe(false)
  })
})

describe('StepsCard goal', () => {
  it('turns the ring success-coloured once the goal is reached', () => {
    const { container, rerender } = render(<StepsCard steps={9000} goal={10000} />)
    const wrap = () => container.querySelector('[class*="stroke-success"]')
    expect(wrap()).toBeNull()
    rerender(<StepsCard steps={10500} goal={10000} />)
    expect(wrap()).not.toBeNull()
  })
})
