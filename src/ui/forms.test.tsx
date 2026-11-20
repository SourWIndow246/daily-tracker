import { useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Chip } from './Chip'
import { Field } from './Field'
import { NumberStepper } from './NumberStepper'
import { Scale } from './Scale'
import { TextArea } from './TextArea'
import { TextInput } from './TextInput'
import { Toggle } from './Toggle'

describe('Field + TextInput', () => {
  it('links label, hint and error to the control', () => {
    render(
      <Field label="Name" hint="Shown on Today" error="Required">
        {(p) => <TextInput {...p} />}
      </Field>,
    )
    const input = screen.getByLabelText('Name')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Required Shown on Today')
    expect(screen.getByRole('alert')).toHaveTextContent('Required')
  })
  it('has no invalid flag without an error', () => {
    render(<Field label="Name">{(p) => <TextInput {...p} />}</Field>)
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid')
  })
})

describe('TextArea', () => {
  it('accepts typing', async () => {
    render(<TextArea aria-label="Note" />)
    await userEvent.type(screen.getByLabelText('Note'), 'hello')
    expect(screen.getByLabelText('Note')).toHaveValue('hello')
  })
})

describe('NumberStepper', () => {
  it('steps within bounds', async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <NumberStepper label="Glasses" value={1} min={0} max={2} onChange={onChange} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Increase Glasses' }))
    expect(onChange).toHaveBeenLastCalledWith(2)
    await userEvent.click(screen.getByRole('button', { name: 'Decrease Glasses' }))
    expect(onChange).toHaveBeenLastCalledWith(0)
    rerender(<NumberStepper label="Glasses" value={2} min={0} max={2} onChange={onChange} />)
    expect(screen.getByRole('button', { name: 'Increase Glasses' })).toBeDisabled()
  })
  it('announces the value through an output', () => {
    render(
      <NumberStepper label="Glasses" value={3} onChange={() => {}} format={(n) => `${n} cups`} />,
    )
    expect(screen.getByText('3 cups').tagName).toBe('OUTPUT')
  })
})

describe('Scale', () => {
  function Harness() {
    const [v, setV] = useState<number | null>(null)
    return (
      <Scale
        label="Mood"
        value={v}
        onChange={setV}
        labels={['Rough', 'Low', 'Okay', 'Good', 'Great']}
      />
    )
  }
  it('is a radiogroup with one radio per value, selectable by click and keyboard', async () => {
    render(<Harness />)
    expect(screen.getByRole('radiogroup', { name: 'Mood' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(5)
    await userEvent.click(screen.getByRole('radio', { name: '4, Good' }))
    expect(screen.getByRole('radio', { name: '4, Good' })).toBeChecked()
    await userEvent.keyboard('{ArrowRight}')
    // Radix moves focus on arrow keys; selection-on-focus depends on real key timing, so confirm with Space.
    await waitFor(() => expect(screen.getByRole('radio', { name: '5, Great' })).toHaveFocus())
    await userEvent.keyboard(' ')
    expect(screen.getByRole('radio', { name: '5, Great' })).toBeChecked()
  })
  it('supports a 3-point scale', () => {
    render(<Scale label="Intensity" max={3} value={2} onChange={() => {}} />)
    expect(screen.getAllByRole('radio')).toHaveLength(3)
  })
})

describe('Chip', () => {
  it('exposes pressed state when selected is provided', async () => {
    const onClick = vi.fn()
    render(
      <Chip selected onClick={onClick}>
        work
      </Chip>,
    )
    const chip = screen.getByRole('button', { name: 'work' })
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(chip)
    expect(onClick).toHaveBeenCalled()
  })
  it('is a plain button when selected is omitted', () => {
    render(<Chip>work</Chip>)
    expect(screen.getByRole('button', { name: 'work' })).not.toHaveAttribute('aria-pressed')
  })
})

describe('Toggle', () => {
  it('is a switch that reports its state', async () => {
    const onChange = vi.fn()
    render(<Toggle label="Reminders" pressed={false} onPressedChange={onChange} />)
    const t = screen.getByRole('switch', { name: /Reminders/ })
    expect(t).toHaveAttribute('aria-checked', 'false')
    expect(t).not.toHaveAttribute('aria-pressed')
    await userEvent.click(t)
    expect(onChange).toHaveBeenCalledWith(true)
  })
  it('reflects the on state', () => {
    render(<Toggle label="Reminders" pressed onPressedChange={() => {}} />)
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  })
})
