import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useToast } from '@/ui/Toast'
import { parseShortcutUrl, planShortcut, type ShortcutPlan } from './shortcuts'

interface Handle {
  remove: () => Promise<void> | void
}

/** The same URL twice this close together is one launch seen twice, not two taps. */
const DEDUPE_MS = 1500

function scrollToWhenReady(id: string) {
  let tries = 0
  const timer = window.setInterval(() => {
    const el = document.getElementById(id)
    tries += 1
    if (el) {
      window.clearInterval(timer)
      el.scrollIntoView({ block: 'start' })
      el.setAttribute('tabindex', '-1')
      el.focus({ preventScroll: true })
    } else if (tries > 30) window.clearInterval(timer)
  }, 100)
}

/**
 * Handles Android app shortcuts: the cold-start URL (`getLaunchUrl`) and later ones while the app
 * is running (`appUrlOpen`). Renders nothing; mounted only inside the native app.
 */
export function ShortcutEvents() {
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()

  const latest = useRef({ navigate, location, toast })
  useEffect(() => {
    latest.current = { navigate, location, toast }
  })

  useEffect(() => {
    let cancelled = false
    const handles: Handle[] = []
    let last = { url: '', at: 0 }

    async function run(plan: ShortcutPlan) {
      const { navigate: go, location: loc, toast: say } = latest.current
      if (plan.kind === 'navigate') {
        void go(plan.to)
        if (plan.scrollToId) scrollToWhenReady(plan.scrollToId)
      } else if (plan.kind === 'quickAdd') {
        // Layout opens the quick-add sheet on this item, then clears the state.
        void go(`${loc.pathname}${loc.search}`, { replace: true, state: { quickAdd: plan.id } })
      } else {
        // Reliable and instant: add a glass for today, then show Today with a toast.
        try {
          const [{ quickAddWater }, { todayKey }] = await Promise.all([
            import('@/features/health/water.actions'),
            import('@/core/dates'),
          ])
          const message = await quickAddWater(todayKey())
          void go('/')
          say(message)
        } catch {
          say({ message: 'Could not log water. Try again.', tone: 'error' })
        }
      }
    }

    function handle(url: unknown) {
      const target = parseShortcutUrl(url)
      if (target === null) return
      const now = Date.now()
      if (last.url === url && now - last.at < DEDUPE_MS) return
      last = { url: url as string, at: now }
      void run(planShortcut(target))
    }

    void (async () => {
      const { App } = await import('@capacitor/app')
      if (cancelled) return
      const h = await App.addListener('appUrlOpen', (e) => handle(e.url))
      if (cancelled) void h.remove()
      else handles.push(h)
      const launch = await App.getLaunchUrl()
      if (!cancelled) handle(launch?.url)
    })().catch(() => {}) // a missing plugin must never break the app

    return () => {
      cancelled = true
      for (const h of handles) void h.remove()
    }
  }, [])

  return null
}
