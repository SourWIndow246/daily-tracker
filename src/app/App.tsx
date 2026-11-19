import { BrowserRouter, Route, Routes } from 'react-router'
import { ToastProvider } from '@/ui/Toast'
import { ErrorBoundary } from './ErrorBoundary'
import { Layout } from './Layout'
import { NotFound } from './NotFound'
import { ThemeProvider } from './ThemeProvider'
import { UpdatePrompt } from './UpdatePrompt'
import { registry } from './registry'

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ErrorBoundary>
          <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                {registry.routes.map((r) => (
                  <Route key={r.path} path={r.path} element={r.element} />
                ))}
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ErrorBoundary>
        <UpdatePrompt />
      </ToastProvider>
    </ThemeProvider>
  )
}
