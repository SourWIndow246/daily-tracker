import { BrowserRouter, Route, Routes } from 'react-router'
import { MotionConfig } from 'motion/react'
import { isNative } from '@/core/platform'
import { ToastProvider } from '@/ui/Toast'
import { AppLockGate } from './AppLockGate'
import { AuthCallbackEvents } from './AuthCallbackEvents'
import { ErrorBoundary } from './ErrorBoundary'
import { Layout } from './Layout'
import { NativeEvents } from './NativeEvents'
import { NotFound } from './NotFound'
import { RecurringPoster } from './RecurringPoster'
import { ShortcutEvents } from './ShortcutEvents'
import { ThemeProvider } from './ThemeProvider'
import { UpdatePrompt } from './UpdatePrompt'
import { HealthConnectEvents } from './HealthConnectEvents'
import { PhoneStepEvents } from '@/features/steps/PhoneStepEvents'
import { WidgetEvents } from './WidgetEvents'
import { registry } from './registry'

export function App() {
  const native = isNative()
  return (
    // "user" honours prefers-reduced-motion: transforms and layout animations are skipped.
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <ErrorBoundary>
            <BrowserRouter>
              <RecurringPoster />
              {native && <NativeEvents />}
              {native && <ShortcutEvents />}
              {native && <AuthCallbackEvents />}
              {native && <WidgetEvents />}
              {native && <HealthConnectEvents />}
              {native && <PhoneStepEvents />}
              <AppLockGate>
                <Routes>
                  <Route element={<Layout />}>
                    {registry.routes.map((r) => (
                      <Route key={r.path} path={r.path} element={r.element} />
                    ))}
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Routes>
              </AppLockGate>
            </BrowserRouter>
          </ErrorBoundary>
          {/* The app ships its own files, so it has no service worker to update. */}
          {!native && <UpdatePrompt />}
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  )
}
