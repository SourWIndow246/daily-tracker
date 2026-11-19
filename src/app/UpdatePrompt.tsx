import { useRegisterSW } from 'virtual:pwa-register/react'
import { useEffect } from 'react'
import { useToast } from '@/ui/Toast'

/** Offers a reload when a new service worker is waiting (registerType: 'prompt'). */
export function UpdatePrompt() {
  const { toast } = useToast()
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    if (needRefresh) {
      toast({
        message: 'A new version is ready.',
        action: { label: 'Reload', onClick: () => void updateServiceWorker(true) },
        duration: 0,
      })
    }
  }, [needRefresh, toast, updateServiceWorker])

  useEffect(() => {
    if (offlineReady) toast('Ready to work offline.')
  }, [offlineReady, toast])

  return null
}
