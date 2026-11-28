import { useEffect } from 'react'
import { finishOAuth, isAuthCallback } from '@/core/sync'
import { useToast } from '@/ui/Toast'

/**
 * Android app only: Google sign-in runs in a browser tab and comes back through
 * dailytracker://auth-callback?code=... This finishes the sign-in, closes the tab and says so.
 * Handles both a running app (appUrlOpen) and one Android restarted meanwhile (the launch URL).
 */
export function AuthCallbackEvents() {
  const { toast } = useToast()

  useEffect(() => {
    let cancelled = false
    const handles: { remove: () => Promise<void> }[] = []
    const seen = new Set<string>()

    async function handle(url: unknown) {
      if (!isAuthCallback(url) || seen.has(url)) return
      seen.add(url) // a code works once: never exchange the same one twice
      try {
        await finishOAuth(url)
        toast('Signed in with Google.')
      } catch (err) {
        toast({
          message:
            err instanceof Error && err.message
              ? `Google sign-in did not finish: ${err.message}`
              : 'Google sign-in did not finish. Try again.',
          tone: 'error',
        })
      } finally {
        try {
          const { Browser } = await import('@capacitor/browser')
          await Browser.close()
        } catch {
          // The tab may already be gone; nothing to do.
        }
      }
    }

    void (async () => {
      const { App } = await import('@capacitor/app')
      if (cancelled) return
      const h = await App.addListener('appUrlOpen', (e) => void handle(e.url))
      if (cancelled) void h.remove()
      else handles.push(h)
      const launch = await App.getLaunchUrl()
      if (!cancelled) void handle(launch?.url)
    })().catch(() => {}) // a missing plugin must never break the app

    return () => {
      cancelled = true
      for (const h of handles) void h.remove()
    }
  }, [toast])

  return null
}
