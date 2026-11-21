export type BackAction = 'back' | 'home' | 'up' | 'minimize'

/**
 * What the Android back button should do: step back, fall to Today (or to the Me page when on a
 * settings sub-page opened without history), or leave the app at the root.
 */
export function backAction(s: { pathname: string; hasHistory: boolean }): BackAction {
  if (s.pathname === '/') return 'minimize'
  if (s.hasHistory) return 'back'
  return s.pathname.startsWith('/settings/') ? 'up' : 'home'
}
