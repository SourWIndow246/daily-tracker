import { useCallback, useEffect, useState } from 'react'

/** Chromium's install event; not in lib.dom yet. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface InstallState {
  /** The browser has offered an install prompt we can trigger. */
  canInstall: boolean
  /** Already running as an installed app. */
  installed: boolean
  /** iPhone/iPad Safari has no prompt; the user must use Share > Add to Home Screen. */
  showIosHint: boolean
  install: () => Promise<void>
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent)

export function useInstallPrompt(): InstallState {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isStandalone)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault() // keep the event so the button can fire it later
      setEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = useCallback(async () => {
    if (!event) return
    await event.prompt()
    await event.userChoice
    setEvent(null) // a prompt event can only be used once
  }, [event])

  return {
    canInstall: !installed && event !== null,
    installed,
    showIosHint: !installed && event === null && isIos(),
    install,
  }
}
