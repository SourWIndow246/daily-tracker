import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { getSettings, useSettings } from '@/core/settings'
import { syncNow } from '@/core/sync'
import { backAction } from './backAction'

interface Handle {
  remove: () => Promise<void> | void
}

/**
 * Wires the Android app to the router and the OS: back button, resume-to-sync, reminder taps,
 * saved reminders re-armed at start, and system-bar icon colours. Renders nothing; mounted only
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
      const [{ App }, { LocalNotifications }, { syncReminders }] = await Promise.all([
        import('@capacitor/app'),
        import('@capacitor/local-notifications'),
        import('@/core/reminders.native'),
      ])
      if (cancelled) return

      keep(
        await App.addListener('backButton', () => {
          const { navigate: go, location: loc } = nav.current
          const action = backAction({ pathname: loc.pathname, hasHistory: loc.key !== 'default' })
          if (action === 'back') void go(-1)
          else if (action === 'home') void go('/', { replace: true })
          else void App.minimizeApp()
        }),
      )
      // Coming back to the app: fetch what other devices changed while it was in the background.
      keep(await App.addListener('resume', () => void syncNow()))
      keep(
        await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
          const route: unknown = e.notification.extra?.route
          void nav.current.navigate(
            typeof route === 'string' && route.startsWith('/') ? route : '/',
          )
        }),
      )
      // Re-arm saved reminders at every start (an update or restore can drop OS alarms).
      await syncReminders((await getSettings()).reminders)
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
