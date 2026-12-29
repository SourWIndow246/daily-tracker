import { describe, expect, it } from 'vitest'
import lines from '../../android/app/src/test/resources/lines.json'
import { readLine } from './line'

describe('readLine', () => {
  it.each(lines.cases)('reads "$text"', ({ text, task, money, first }) => {
    const got = readLine(text, lines.today, lines)
    expect(got && [got.task.title, got.task.due]).toEqual(task)
    const m = got?.money
    expect(m?.sure ? 'money' : 'task').toBe(first)
    expect(m ? [m.income ? 'in' : 'out', m.amount, m.name, m.note, m.date] : null).toEqual(money)
  })
})
