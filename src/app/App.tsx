import { BrowserRouter, Route, Routes } from 'react-router'
import { MotionConfig } from 'motion/react'
import { ToastProvider } from '@/ui/Toast'
import { AppLockGate } from './AppLockGate'
import { ErrorBoundary } from './ErrorBoundary'
import { Layout } from './Layout'
import { NotFound } from './NotFound'
import { RecurringPoster } from './RecurringPoster'
import { ThemeProvider } from './ThemeProvider'
import { UpdatePrompt } from './UpdatePrompt'
import { registry } from './registry'

export function App() {
  return (
    // "user" honours prefers-reduced-motion: transforms and layout animations are skipped.
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <ErrorBoundary>
            <BrowserRouter>
              <RecurringPoster />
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
          <UpdatePrompt />
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  )
}
