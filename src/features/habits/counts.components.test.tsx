import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { Habit } from '@/core/types'
import { LONG_PRESS_MS } from '@/ui/useLongPress'
import { CountAdjuster } from './CountAdjuster'
import { CountRing } from './CountRing'
import { HabitActionsSheet } from './HabitActionsSheet'
import { HabitRow } from './HabitRow'
import { HabitTargetFields } from './HabitTargetFields'
import type { TargetFieldsValue } from './habits.count'

const LONG_NAME = 'Read a book chapter every single evening before bed'

const habit = (over: Record<string, unknown> = {}): Habit =>
  ({
    id: 'h1',
    name: LONG_NAME,
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    dirty: 0,
    target: 20,
    unit: 'pages',
    ...over,
  }) as Habit

describe('CountRing', () => {
  it('has the accessible label "12 of 20 pages"', () => {
    render(<CountRing count={12} target={20} unit="pages" color="teal" />)
    expect(screen.getByRole('img', { name: '12 of 20 pages' })).toBeInTheDocument()
  })
  it('shows a check once the target is met', () => {
    const { container, rerender } = render(<CountRing count={19} target={20} color="teal" />)
    expect(container.querySelector('path[d^="M5 12.5"]')).toBeNull()
    rerender(<CountRing count={20} target={20} color="teal" />)
    expect(container.querySelector('path[d^="M5 12.5"]')).not.toBeNull()
  })
})

describe('HabitRow for a count habit', () => {
  const renderRow = (props: Partial<Parameters<typeof HabitRow>[0]> = {}) =>
    render(
      <HabitRow
        habit={habit()}
        done={false}
        streak={0}
        count={12}
        onToggle={() => {}}
        {...props}
      />,
    )

  it('shows the full name and "12 / 20 pages" and labels the ring', () => {
    renderRow()
    expect(screen.getByText(LONG_NAME)).toBeInTheDocument()
    expect(screen.getByText(LONG_NAME).parentElement).toHaveTextContent('12 / 20 pages')
    expect(screen.getByRole('img', { name: '12 of 20 pages' })).toBeInTheDocument()
  })
  it('is not a pressed toggle, and tapping calls onToggle', async () => {
    const onToggle = vi.fn()
    renderRow({ onToggle })
    const btn = screen.getByRole('button')
    expect(btn).not.toHaveAttribute('aria-pressed')
    await userEvent.click(btn)
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
  it('long-press opens the menu without adding', () => {
    vi.useFakeTimers()
    const onToggle = vi.fn()
    const onMenu = vi.fn()
    renderRow({ onToggle, onMenu })
    const btn = screen.getByRole('button')
    fireEvent.pointerDown(btn, { clientX: 1, clientY: 1 })
    vi.advanceTimersByTime(LONG_PRESS_MS + 10)
    fireEvent.click(btn)
    expect(onMenu).toHaveBeenCalledTimes(1)
    expect(onToggle).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
  it('keeps an ordinary habit as a pressed toggle', () => {
    render(
      <HabitRow
        habit={habit({ target: undefined, unit: undefined })}
        done
        streak={0}
        onToggle={() => {}}
      />,
    )
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('CountAdjuster', () => {
  const setup = (value = 12, target = 20) => {
    const onChange = vi.fn()
    const onSet = vi.fn()
    render(
      <CountAdjuster
        value={value}
        target={target}
        unit="pages"
        color="teal"
        onChange={onChange}
        onSet={onSet}
      />,
    )
    return { onChange, onSet }
  }
  it('adds quick amounts and subtracts one step', async () => {
    const { onChange } = setup()
    await userEvent.click(screen.getByRole('button', { name: /add 5$/ }))
    expect(onChange).toHaveBeenLastCalledWith(17)
    await userEvent.click(screen.getByRole('button', { name: /remove 1$/ }))
    expect(onChange).toHaveBeenLastCalledWith(11)
  })
  it('adds a delta instead of an absolute amount when onAdd is given', async () => {
    const onChange = vi.fn()
    const onAdd = vi.fn()
    render(<CountAdjuster value={12} target={20} color="teal" onChange={onChange} onAdd={onAdd} />)
    await userEvent.click(screen.getByRole('button', { name: /add 5$/ }))
    await userEvent.click(screen.getByRole('button', { name: /remove 1$/ }))
    expect(onAdd).toHaveBeenNthCalledWith(1, 5)
    expect(onAdd).toHaveBeenNthCalledWith(2, -1)
    expect(onChange).not.toHaveBeenCalled()
  })
  it('sizes quick amounts to the target', () => {
    setup(0, 10000)
    expect(screen.getByRole('button', { name: /add 500$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add 5000$/ })).toBeInTheDocument()
  })
  it('cannot go below zero', () => {
    setup(0)
    expect(screen.getByRole('button', { name: /remove 1$/ })).toBeDisabled()
  })
  it('sets an exact amount and rejects junk', async () => {
    const { onChange, onSet } = setup()
    const input = screen.getByLabelText('Set an exact amount')
    await userEvent.type(input, 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Set' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/whole number/)
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.clear(input)
    await userEvent.type(input, '35')
    await userEvent.click(screen.getByRole('button', { name: 'Set' }))
    expect(onChange).toHaveBeenCalledWith(35)
    expect(onSet).toHaveBeenCalled()
  })
})

describe('HabitActionsSheet for a count habit', () => {
  it('offers a reset only once something is logged', () => {
    const base = {
      habit: habit(),
      done: false,
      isToday: true,
      onUndo: () => {},
      onClose: () => {},
    }
    const count = (value: number) => ({
      value,
      target: 20,
      unit: 'pages',
      color: 'teal' as const,
      onChange: () => {},
    })
    const { rerender } = render(
      <MemoryRouter>
        <HabitActionsSheet {...base} count={count(0)} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: /reset today/i })).not.toBeInTheDocument()
    rerender(
      <MemoryRouter>
        <HabitActionsSheet {...base} count={count(7)} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: /reset today/i })).toBeInTheDocument()
  })
})

describe('HabitTargetFields', () => {
  function Harness({ initial }: { initial: TargetFieldsValue }) {
    const [v, setV] = useState(initial)
    return <HabitTargetFields value={v} onChange={setV} />
  }
  it('reveals target and unit when switched on', async () => {
    render(<Harness initial={{ on: false, target: '', unit: '' }} />)
    expect(screen.queryByLabelText('Daily target')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch', { name: 'Track a number' }))
    await userEvent.type(screen.getByLabelText('Daily target'), '20')
    await userEvent.type(screen.getByLabelText('Unit'), 'pages')
    expect(screen.getByLabelText('Daily target')).toHaveValue('20')
    expect(screen.getByLabelText('Unit')).toHaveValue('pages')
  })
  it('shows an error under the target field', () => {
    render(
      <HabitTargetFields
        value={{ on: true, target: '1', unit: '' }}
        onChange={() => {}}
        error={{ field: 'target', message: 'Enter a whole number from 2 to 100,000.' }}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number')
    expect(screen.getByLabelText('Daily target')).toBeInvalid()
  })
  it('limits the unit to 24 characters', () => {
    render(<Harness initial={{ on: true, target: '20', unit: '' }} />)
    expect(screen.getByLabelText('Unit')).toHaveAttribute('maxlength', '24')
  })
})
