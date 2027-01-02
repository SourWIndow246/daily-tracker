import { memo, Suspense, useEffect, useState, type CSSProperties } from 'react'
import { NavLink, useLocation, useOutlet } from 'react-router'
import { Plus } from 'lucide-react'
import { motion } from 'motion/react'
import { select, tap } from '@/core/haptics'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, spring } from '@/ui/motionTokens'
import { Skeleton } from '@/ui/Skeleton'
import { ErrorBoundary } from './ErrorBoundary'
import { prefetchRoute } from './prefetchScreens'
import { FocusHost } from '@/features/focus/FocusHost'
import { QuickAddSheet } from './QuickAddSheet'
import { SyncIndicator } from './SyncIndicator'
import { useRegistry, type NavEntry } from './registry'
import { SidebarLand } from './SidebarLand'
import { useScrollMemory } from './useScrollMemory'
import { Wordmark } from './Wordmark'

/** True once the page has scrolled, so sticky bars can show their hairline only then. */
function useScrolled(threshold = 4): boolean {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return scrolled
}

/** Load a heavy screen's code the first time the user points at, touches or focuses its tab. */
const intent = (path: string) => {
  const go = () => prefetchRoute(path)
  return { onPointerEnter: go, onTouchStart: go, onFocus: go }
}

// Memoised, like Tab: opening quick-add re-renders the shell, and each sliding indicator would
// measure the page again (a forced style pass over the whole document).
const SidebarLink = memo(function SidebarLink({ item }: { item: NavEntry }) {
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      {...intent(item.path)}
      className={({ isActive }) =>
        cn(
          'relative isolate flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-medium transition-colors duration-150',
          isActive ? 'text-ink' : 'text-ink-muted hover:bg-accent/8 hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="sidebar-active"
              aria-hidden="true"
              className="absolute inset-0 -z-10 rounded-md bg-accent/14"
              transition={spring.snappy}
            />
          )}
          <item.icon aria-hidden="true" className={cn('size-5', isActive && 'text-accent')} />
          {item.sidebarLabel}
        </>
      )}
    </NavLink>
  )
})

const tabClass =
  'relative isolate flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-xs'

const Tab = memo(function Tab({ item, pathname }: { item: NavEntry; pathname: string }) {
  const owned = item.alsoActiveOn.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      {...intent(item.path)}
      onClick={() => {
        if (pathname !== item.path) select()
      }}
      className={({ isActive }) =>
        cn(
          tabClass,
          'transition-[color,scale] duration-150 ease-(--ease-out) active:scale-95 motion-reduce:active:scale-100',
          isActive || owned ? 'font-semibold text-accent' : 'text-ink-muted',
        )
      }
    >
      {({ isActive }) => {
        const on = isActive || owned
        return (
          <>
            {on && (
              <motion.span
                layoutId="tab-indicator"
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-full bg-accent/14"
                transition={spring.snappy}
              />
            )}
            <item.icon aria-hidden="true" className="size-5" />
            {item.label}
          </>
        )
      }}
    </NavLink>
  )
})

export function Layout() {
  const [quickOpen, setQuickOpen] = useState(false)
  const location = useLocation()
  const outlet = useOutlet()
  const registry = useRegistry()
  const scrolled = useScrolled()
  useScrollMemory()

  // Ctrl/Cmd+K toggles quick-add from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuickOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const tabs = registry.mobileTabs
  const split = Math.ceil(tabs.length / 2)
  // Where the two lights behind the page stand: 0 on the first screen of the list, 1 on the last.
  const at = registry.nav.findIndex((n) => n.path !== '/' && location.pathname.startsWith(n.path))
  const place = Math.max(0, at) / Math.max(1, registry.nav.length - 1)
  const page = <Suspense fallback={<Skeleton className="h-40 w-full" />}>{outlet}</Suspense>

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <div aria-hidden="true" className="backdrop" style={{ '--place': place } as CSSProperties}>
        <i />
        <i />
      </div>
      <a
        href="#main"
        className="sr-only-focusable fixed left-2 top-2 z-[70] rounded-md bg-accent px-3 py-2 text-accent-ink"
      >
        Skip to content
      </a>

      {/* Desktop sidebar: a floating panel in a column that spans the whole page. */}
      <aside className="hidden py-3 pl-3 lg:block">
        <div className="glass shadow-2 sticky top-3 isolate flex h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-[28px] p-3">
          <SidebarLand shown={location.pathname !== '/'} />
          <Wordmark className="mt-1 mb-4 px-3 text-[2.5rem]" />
          <button
            type="button"
            onClick={() => {
              tap()
              setQuickOpen(true)
            }}
            className="mb-3 flex min-h-11 items-center gap-3 rounded-md bg-accent px-3 text-sm font-medium text-accent-ink shadow-1 transition-[filter,scale] hover:brightness-110 active:scale-[0.98]"
          >
            <Plus aria-hidden="true" className="size-5" />
            <span className="flex-1 text-left">Quick add</span>
            <kbd
              aria-hidden="true"
              className="rounded-sm border border-current/40 px-1.5 py-0.5 font-sans text-xs leading-none"
            >
              Ctrl K
            </kbd>
          </button>
          <nav
            aria-label="Main"
            className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto [scrollbar-width:none]"
          >
            {registry.nav.map((item) => (
              <SidebarLink key={item.path} item={item} />
            ))}
          </nav>
          <SyncIndicator className="mx-1 mb-1 self-start rounded-full bg-[var(--glass-top)] px-3" />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile top bar */}
        <div
          className={cn(
            'sticky top-0 z-20 flex items-center justify-between border-b bg-[var(--bg-glass)] px-4 pt-safe backdrop-blur-md transition-[border-color] duration-200 lg:hidden',
            scrolled ? 'border-line' : 'border-transparent',
          )}
        >
          <Wordmark className="text-[1.75rem]" />
          <SyncIndicator />
        </div>

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[84rem] px-4 pt-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] outline-none lg:px-6 lg:pt-3 lg:pb-12"
        >
          <ErrorBoundary resetKey={location.pathname}>
            {/* Each new screen fades and rises in with a CSS animation (keyed by pathname, not the
                query string). No exit step, so navigation never waits for the old screen, and the
                screen starts partly visible: if an animation is slow or stalls (older Android
                WebViews), content is still on screen instead of a blank page. */}
            <div key={location.pathname} className={CAN_ANIMATE ? 'route-enter' : undefined}>
              {page}
            </div>
          </ErrorBoundary>
        </main>
      </div>

      {/* Phone tab bar: two tabs, the centre "+", two tabs. "+" opens quick-add; it is not a route. */}
      <nav
        aria-label="Tabs"
        className="island shadow-3 fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-md grid-cols-5 rounded-full p-1.5 lg:hidden"
      >
        {tabs.slice(0, split).map((item) => (
          <Tab key={item.path} item={item} pathname={location.pathname} />
        ))}
        <div className="flex items-center justify-center">
          <motion.button
            type="button"
            aria-label="Add to today"
            aria-haspopup="dialog"
            onClick={() => {
              tap()
              setQuickOpen(true)
            }}
            whileTap={{ scale: 0.92 }}
            transition={spring.snappy}
            className="shadow-2 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink"
          >
            <motion.span
              aria-hidden="true"
              className="flex"
              animate={{ rotate: quickOpen ? 135 : 0 }}
              transition={spring.snappy}
            >
              <Plus aria-hidden="true" className="size-6" />
            </motion.span>
          </motion.button>
        </div>
        {tabs.slice(split).map((item) => (
          <Tab key={item.path} item={item} pathname={location.pathname} />
        ))}
      </nav>

      <FocusHost />

      <QuickAddSheet actions={registry.quickAdd} open={quickOpen} onOpenChange={setQuickOpen} />
    </div>
  )
}
