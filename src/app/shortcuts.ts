/**
 * Android home-screen shortcuts (long-press the app icon). Each shortcut opens
 * `dailytracker://open/<action>`; this module turns such a URL into a plan, with no React and no
 * plugins so it is trivially testable. Only the whitelisted actions do anything: an unknown
 * action on our scheme opens Today, and any other scheme is ignored.
 */
export const SHORTCUT_ACTIONS = ['checkin', 'water', 'task', 'weight', 'money', 'meds'] as const
export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number]

/** What a shortcut URL asks for: one of the whitelisted actions, or plain Today for anything unknown. */
export type ShortcutTarget = ShortcutAction | 'today'

/** Quick-add sheet items a shortcut may pre-open (ids from the features' `quickAdd`). */
export const QUICK_ADD_IDS = ['tasks-add', 'weight-log'] as const
export type QuickAddId = (typeof QUICK_ADD_IDS)[number]

export type ShortcutPlan =
  | { kind: 'navigate'; to: '/' | '/money' | '/meds'; scrollToId?: string }
  | { kind: 'water' }
  | { kind: 'quickAdd'; id: QuickAddId }

/** The mood card on Today (the check-in starts there). */
export const CHECKIN_ELEMENT_ID = 'card-health-mood'

// auth-callback belongs to Google sign-in (AuthCallbackEvents), not to the shortcuts.
const OWN = /^dailytracker:\/\/(?!auth-callback)/i
const OPEN = /^dailytracker:\/\/open\/([A-Za-z]+)\/?(?:[?#].*)?$/i

/** null: not our scheme, ignore. Otherwise the whitelisted action, or 'today' when unknown. */
export function parseShortcutUrl(url: unknown): ShortcutTarget | null {
  if (typeof url !== 'string' || !OWN.test(url)) return null
  const name = OPEN.exec(url)?.[1]?.toLowerCase()
  return (SHORTCUT_ACTIONS as readonly string[]).includes(name ?? '')
    ? (name as ShortcutAction)
    : 'today'
}

export function planShortcut(target: ShortcutTarget): ShortcutPlan {
  switch (target) {
    case 'checkin':
      return { kind: 'navigate', to: '/', scrollToId: CHECKIN_ELEMENT_ID }
    case 'water':
      return { kind: 'water' }
    case 'task':
      return { kind: 'quickAdd', id: 'tasks-add' }
    case 'weight':
      return { kind: 'quickAdd', id: 'weight-log' }
    // Opened by the home-screen widgets (read-only sections): just show the page.
    case 'money':
      return { kind: 'navigate', to: '/money' }
    case 'meds':
      return { kind: 'navigate', to: '/meds' }
    default:
      return { kind: 'navigate', to: '/' }
  }
}

/** Reads the quick-add id a shortcut left in router location state; anything else is null. */
export function quickAddFromState(state: unknown): QuickAddId | null {
  if (typeof state !== 'object' || state === null) return null
  const id = (state as { quickAdd?: unknown }).quickAdd
  return (QUICK_ADD_IDS as readonly unknown[]).includes(id) ? (id as QuickAddId) : null
}
