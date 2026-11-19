import { describe, expect, it } from 'vitest'
import type { JournalEntry } from '@/core/types'
import { dailyPrompt, filterEntries, firstLines, PROMPTS, snippet, splitHighlight } from './logic'

const entry = (date: string, body: string): JournalEntry => ({ date, body }) as JournalEntry

describe('dailyPrompt', () => {
  it('has around 30 unique prompts', () => {
    expect(PROMPTS.length).toBeGreaterThanOrEqual(30)
    expect(new Set(PROMPTS).size).toBe(PROMPTS.length)
  })
  it('is deterministic for a date and varies across days', () => {
    expect(dailyPrompt('2026-03-10')).toBe(dailyPrompt('2026-03-10'))
    const seen = new Set(
      Array.from({ length: 30 }, (_, i) =>
        dailyPrompt(`2026-03-${String(i + 1).padStart(2, '0')}`),
      ),
    )
    expect(seen.size).toBeGreaterThan(10)
  })
})

describe('splitHighlight', () => {
  it('splits into matched and unmatched parts, case-insensitively', () => {
    expect(splitHighlight('Went for a Walk, walked far', 'walk')).toEqual([
      { text: 'Went for a ', match: false },
      { text: 'Walk', match: true },
      { text: ', ', match: false },
      { text: 'walk', match: true },
      { text: 'ed far', match: false },
    ])
  })
  it('treats regex characters literally', () => {
    expect(splitHighlight('cost (a+b) ok', '(a+b)')).toEqual([
      { text: 'cost ', match: false },
      { text: '(a+b)', match: true },
      { text: ' ok', match: false },
    ])
  })
  it('returns one plain part for an empty query or no match', () => {
    expect(splitHighlight('hello', '')).toEqual([{ text: 'hello', match: false }])
    expect(splitHighlight('hello', 'zzz')).toEqual([{ text: 'hello', match: false }])
  })
  it('never interprets markup: it is returned as text', () => {
    const parts = splitHighlight('<b>x</b>', 'x')
    expect(parts.map((p) => p.text).join('')).toBe('<b>x</b>')
  })
})

describe('filterEntries', () => {
  const list = [
    entry('2026-03-01', 'Great Coffee'),
    entry('2026-03-03', 'Long run'),
    entry('2026-03-02', 'coffee again'),
  ]
  it('matches case-insensitively and sorts newest first', () => {
    expect(filterEntries(list, 'COFFEE').map((e) => e.date)).toEqual(['2026-03-02', '2026-03-01'])
  })
  it('returns everything newest first for a blank query', () => {
    expect(filterEntries(list, '  ').map((e) => e.date)).toEqual([
      '2026-03-03',
      '2026-03-02',
      '2026-03-01',
    ])
  })
})

describe('firstLines', () => {
  it('returns the first two non-empty lines', () => {
    expect(firstLines('\n\nOne\n\nTwo\nThree')).toBe('One\nTwo')
  })
  it('strips leading heading and list markers', () => {
    expect(firstLines('## What went well?\n- sunshine')).toBe('What went well?\nsunshine')
  })
  it('is empty for blank text', () => {
    expect(firstLines('  \n ')).toBe('')
  })
})

describe('snippet', () => {
  it('returns the start of the text when there is no query', () => {
    expect(snippet('short text', '')).toBe('short text')
  })
  it('centres on the first match with ellipses when it is deep in the text', () => {
    const body = `${'a'.repeat(200)} needle ${'b'.repeat(200)}`
    const s = snippet(body, 'needle')
    expect(s).toContain('needle')
    expect(s.startsWith('…')).toBe(true)
    expect(s.length).toBeLessThan(200)
  })
})
