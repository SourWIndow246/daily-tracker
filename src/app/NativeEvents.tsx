import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useSettings } from '@/core/settings'
import { isLocked } from '@/core/lockState'
import { watchDateChange, watchPlanData } from '@/core/reminders.load'
import { syncNow } from '@/core/sync'
import { focusUi } from '@/features/focus/focus.ui'
import { backAction } from './backAction'

interface Handle {
  remove: () => Promise<void> | void
}

/**
 * Wires the Android app to the router and the OS: back button, resume-to-sync, reminder taps,
 * reminders rebuilt at start, on change and on a new day, and system-bar icon colours. Renders nothing; mounted only
 * inside the native app. Plugins load lazily so the web bundle never carries them.
 */
export function NativeEvents() {
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useSettings()

  // The listeners are registered once; they read the latest location through this ref.
  const nav = useRef({ navigate, location })
  useEffect(() => {
    nav.current = { navigate, location }
  })

  useEffect(() => {
    let cancelled = false
    const handles: Handle[] = []
    const keep = (h: Handle) => (cancelled ? void h.remove() : handles.push(h))

    void (async () => {
      const [{ App }, { LocalNotifications }, { syncReminders }, { Keyboard }] = await Promise.all([
        import('@capacitor/app'),
        import('@capacitor/local-notifications'),
        import('@/core/reminders.native'),
        import('@capacitor/keyboard'),
      ])
      if (cancelled) return

      // While the keyboard is up, hide the tab bar (CSS keys off this attribute) so the field being
      // typed into keeps the space, instead of the bar floating above the keyboard.
      const root = document.documentElement
      try {
        keep(await Keyboard.addListener('keyboardWillShow', () => (root.dataset.keyboard = 'open')))
        keep(await Keyboard.addListener('keyboardWillHide', () => delete root.dataset.keyboard))
      } catch {
        // Keyboard plugin unavailable: the tab bar just stays visible.
      }

      keep(
        await App.addListener('backButton', () => {
          // The focus view sits above everything: back minimises it (the timer keeps running).
          if (focusUi.isShowing()) return focusUi.minimise()
          const { navigate: go, location: loc } = nav.current
          const action = backAction({
            pathname: loc.pathname,
            hasHistory: loc.key !== 'default',
            locked: isLocked(),
          })
          if (action === 'back') void go(-1)
          else if (action === 'up') void go('/settings', { replace: true })
          else if (action === 'home') void go('/', { replace: true })
          else void App.minimizeApp()
        }),
      )
      // Coming back to the app: fetch what other devices changed while it was in the background.
      keep(
        await App.addListener('resume', () => {
          void syncNow()
          // Back from settings (e.g. "Alarms & reminders" just allowed), or a new day: re-plan.
          void syncReminders().catch(() => {})
        }),
      )
      keep(
        await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
          const route: unknown = e.notification.extra?.route
          void nav.current.navigate(
            typeof route === 'string' && route.startsWith('/') ? route : '/',
          )
        }),
      )
      // Reminders are one-shot notifications for a rolling window, so rebuild them at every start
      // (an update or restore can drop OS alarms), when the data they depend on changes (debounced),
      // and just after midnight while the app is open. Resume (above) covers the rest.
      keep({ remove: watchPlanData(() => void syncReminders().catch(() => {})) })
      keep({ remove: watchDateChange(() => void syncReminders().catch(() => {})) })
      await syncReminders()
    })().catch(() => {}) // a missing plugin must never break the app

    return () => {
      cancelled = true
      for (const h of handles) void h.remove()
    }
  }, [])

  // Status and navigation bar icons follow the app's own theme, not only the phone's.
  useEffect(() => {
    void import('@capacitor/core')
      .then(({ SystemBars, SystemBarsStyle }) =>
        SystemBars.setStyle({
          style:
            theme === 'dark'
              ? SystemBarsStyle.Dark
              : theme === 'light'
                ? SystemBarsStyle.Light
                : SystemBarsStyle.Default,
        }),
      )
      .catch(() => {})
  }, [theme])

  return null
}
