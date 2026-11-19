import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Ellipsis } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/ui/cn'
import { DURATION, EASE_OUT, RISE, spring } from '@/ui/motionTokens'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { ErrorBoundary } from './ErrorBoundary'
import { QuickAddFab } from './QuickAddFab'
import { SyncIndicator } from './SyncIndicator'
import { registry } from './registry'

type NavEntry = (typeof registry.nav)[number]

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

function SidebarLink({
  item,
  onNavigate,
  indicatorId,
}: {
  item: NavEntry
  onNavigate?: () => void
  /** When set, the active background slides between links that share this id. */
  indicatorId?: string
}) {
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'relative isolate flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-150',
          isActive ? 'text-ink' : 'text-ink-muted hover:bg-surface-2/70 hover:text-ink',
          isActive && !indicatorId && 'bg-surface-2',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && indicatorId && (
            <motion.span
              layoutId={indicatorId}
              aria-hidden="true"
              className="absolute inset-0 -z-10 rounded-md border border-line bg-surface-2 shadow-1"
              transition={spring.snappy}
            />
          )}
          <item.icon aria-hidden="true" className={cn('size-5', isActive && 'text-accent')} />
          {item.label}
        </>
      )}
    </NavLink>
  )
}

const tabClass = 'relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs'

export function Layout() {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()
  const scrolled = useScrolled()

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only-focusable fixed left-2 top-2 z-[70] rounded-md bg-accent px-3 py-2 text-accent-ink"
      >
        Skip to content
      </a>

      {/* Desktop sidebar: the column spans the whole page, the content inside sticks to the viewport. */}
      <aside className="hidden border-r border-line bg-[var(--surface-glass)] backdrop-blur-md lg:block">
        <div className="sticky top-0 flex h-dvh flex-col p-4">
          <p className="mb-4 px-3 font-display text-2xl font-semibold">Daily</p>
          <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
            {registry.nav.map((item) => (
              <SidebarLink key={item.path} item={item} indicatorId="sidebar-active" />
            ))}
          </nav>
          <SyncIndicator className="px-3" />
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
          <p className="font-display text-xl font-semibold">Daily</p>
          <SyncIndicator />
        </div>

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-5xl px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none lg:px-8 lg:pt-8 lg:pb-12"
        >
          <ErrorBoundary resetKey={location.pathname}>
            {/* Each route fades in and rises a few px. Keyed by pathname, not the query string. */}
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: RISE }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
            >
              <Suspense fallback={<Skeleton className="h-40 w-full" />}>
                <Outlet />
              </Suspense>
            </motion.div>
          </ErrorBoundary>
        </main>
      </div>

      <QuickAddFab actions={registry.quickAdd} />

      {/* Mobile bottom tab bar: up to four tabs plus More */}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-[var(--surface-glass)] pb-safe backdrop-blur-md lg:hidden"
      >
        {registry.mobileTabs.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                tabClass,
                'transition-colors duration-150',
                isActive ? 'font-semibold text-accent' : 'text-ink-muted',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="tab-indicator"
                    aria-hidden="true"
                    className="absolute inset-x-4 top-0 h-0.5 rounded-sm bg-accent"
                    transition={spring.snappy}
                  />
                )}
                <motion.span
                  aria-hidden="true"
                  className="flex"
                  animate={{ y: isActive ? -2 : 0 }}
                  transition={spring.snappy}
                >
                  <item.icon aria-hidden="true" className="size-5" />
                </motion.span>
                {item.label}
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(tabClass, 'text-ink-muted')}
        >
          <Ellipsis aria-hidden="true" className="size-5" />
          More
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen} title="More">
        <nav aria-label="More" className="flex flex-col gap-1">
          {registry.overflowNav.map((item) => (
            <SidebarLink key={item.path} item={item} onNavigate={() => setMoreOpen(false)} />
          ))}
        </nav>
      </Sheet>
    </div>
  )
}
