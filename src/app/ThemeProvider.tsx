import { useEffect, useRef, type ReactNode } from 'react'
import { useSettings } from '@/core/settings'

/** Mirrors theme + accent settings onto <html data-theme data-accent>; tokens.css does the rest. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { theme, accent } = useSettings()
  const applied = useRef(false)
  useEffect(() => {
    const root = document.documentElement
    // Cross-fade colours on a theme change, but not on the first paint.
    const fade = applied.current && root.dataset.theme !== theme
    if (fade) root.classList.add('theme-fade')
    root.dataset.theme = theme
    root.dataset.accent = accent
    applied.current = true
    if (fade) setTimeout(() => root.classList.remove('theme-fade'), 300)
  }, [theme, accent])
  return <>{children}</>
}
