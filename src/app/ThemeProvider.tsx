import { useEffect, type ReactNode } from 'react'
import { useSettings } from '@/core/settings'

/** Mirrors theme + accent settings onto <html data-theme data-accent>; tokens.css does the rest. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { theme, accent } = useSettings()
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.accent = accent
  }, [theme, accent])
  return <>{children}</>
}
