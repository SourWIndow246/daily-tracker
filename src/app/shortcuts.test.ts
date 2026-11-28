import { describe, expect, it } from 'vitest'
import { parseShortcutUrl, planShortcut, quickAddFromState } from './shortcuts'

describe('parseShortcutUrl', () => {
  it('maps the whitelisted actions', () => {
    expect(parseShortcutUrl('dailytracker://open/money')).toBe('money')
    expect(parseShortcutUrl('dailytracker://open/meds')).toBe('meds')
    expect(parseShortcutUrl('dailytracker://open/checkin')).toBe('checkin')
    expect(parseShortcutUrl('dailytracker://open/water')).toBe('water')
    expect(parseShortcutUrl('dailytracker://open/task')).toBe('task')
    expect(parseShortcutUrl('dailytracker://open/weight')).toBe('weight')
  })

  it('tolerates case, a trailing slash, a query and a hash', () => {
    expect(parseShortcutUrl('DailyTracker://open/Water/')).toBe('water')
    expect(parseShortcutUrl('dailytracker://open/task?x=1')).toBe('task')
    expect(parseShortcutUrl('dailytracker://open/weight#top')).toBe('weight')
  })

  it('sends unknown or malformed actions on our scheme to Today', () => {
    for (const url of [
      'dailytracker://open/settings',
      'dailytracker://open/../settings',
      'dailytracker://open/',
      'dailytracker://open',
      'dailytracker://other/water',
      'dailytracker://open/water/extra',
      'dailytracker://open/%2Fsettings',
    ]) {
      expect(parseShortcutUrl(url)).toBe('today')
    }
  })

  it('ignores anything that is not our scheme', () => {
    expect(parseShortcutUrl('https://example.com/open/water')).toBeNull()
    expect(parseShortcutUrl('com.dailytracker.app://open/water')).toBeNull()
    expect(parseShortcutUrl('')).toBeNull()
    expect(parseShortcutUrl(undefined)).toBeNull()
    expect(parseShortcutUrl(42)).toBeNull()
  })

  it('leaves the Google sign-in callback alone (it is not a shortcut)', () => {
    expect(parseShortcutUrl('dailytracker://auth-callback?code=abc')).toBeNull()
    expect(parseShortcutUrl('DAILYTRACKER://Auth-Callback?code=abc')).toBeNull()
  })
})

describe('planShortcut', () => {
  it('plans each action', () => {
    expect(planShortcut('checkin')).toEqual({
      kind: 'navigate',
      to: '/',
      scrollToId: 'card-health-mood',
    })
    expect(planShortcut('water')).toEqual({ kind: 'water' })
    expect(planShortcut('task')).toEqual({ kind: 'quickAdd', id: 'tasks-add' })
    expect(planShortcut('weight')).toEqual({ kind: 'quickAdd', id: 'weight-log' })
    expect(planShortcut('today')).toEqual({ kind: 'navigate', to: '/' })
    expect(planShortcut('money')).toEqual({ kind: 'navigate', to: '/money' })
    expect(planShortcut('meds')).toEqual({ kind: 'navigate', to: '/meds' })
  })
})

describe('quickAddFromState', () => {
  it('accepts only known quick-add ids', () => {
    expect(quickAddFromState({ quickAdd: 'tasks-add' })).toBe('tasks-add')
    expect(quickAddFromState({ quickAdd: 'weight-log' })).toBe('weight-log')
    expect(quickAddFromState({ quickAdd: 'money-expense' })).toBeNull()
    expect(quickAddFromState(null)).toBeNull()
    expect(quickAddFromState('tasks-add')).toBeNull()
    expect(quickAddFromState({})).toBeNull()
  })
})
