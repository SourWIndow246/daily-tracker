export type BackAction = 'back' | 'home' | 'minimize'

/** What the Android back button should do: step back, fall to Today, or leave the app at the root. */
export function backAction(s: { pathname: string; hasHistory: boolean }): BackAction {
  if (s.pathname === '/') return 'minimize'
  return s.hasHistory ? 'back' : 'home'
}
