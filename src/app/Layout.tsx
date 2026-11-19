import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Ellipsis } from 'lucide-react'
import { cn } from '@/ui/cn'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { ErrorBoundary } from './ErrorBoundary'
import { QuickAddFab } from './QuickAddFab'
import { SyncIndicator } from './SyncIndicator'
import { registry } from './registry'

type NavEntry = (typeof registry.nav)[number]

function SidebarLink({ item, onNavigate }: { item: NavEntry; onNavigate?: () => void }) {
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
          isActive ? 'bg-surface-2 text-ink' : 'text-ink-muted hover:bg-surface-2 hover:text-ink',
        )
      }
    >
      <item.icon aria-hidden="true" className="size-5" />
      {item.label}
    </NavLink>
  )
}

const tabClass = 'relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs'

export function Layout() {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()

  return (
    <div className="min-h-dvh lg:pl-60">
      <a
        href="#main"
        className="sr-only-focusable fixed left-2 top-2 z-[70] rounded-md bg-accent px-3 py-2 text-accent-ink"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-surface p-4 lg:flex">
        <p className="mb-4 px-3 font-display text-2xl font-semibold">Daily</p>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
          {registry.nav.map((item) => (
            <SidebarLink key={item.path} item={item} />
          ))}
        </nav>
        <SyncIndicator className="px-3" />
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg px-4 pt-safe lg:hidden">
        <p className="font-display text-xl font-semibold">Daily</p>
        <SyncIndicator />
      </div>

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none lg:px-8 lg:pt-8 lg:pb-12"
      >
        <ErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      <QuickAddFab actions={registry.quickAdd} />

      {/* Mobile bottom tab bar: up to four tabs plus More */}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-safe lg:hidden"
      >
        {registry.mobileTabs.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(tabClass, isActive ? 'font-semibold text-accent' : 'text-ink-muted')
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 top-0 h-0.5 rounded-sm bg-accent"
                  />
                )}
                <item.icon aria-hidden="true" className="size-5" />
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
