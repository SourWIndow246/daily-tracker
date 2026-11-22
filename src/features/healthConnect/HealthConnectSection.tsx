import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react'
import { isNative } from '@/core/platform'
import { useSettings } from '@/core/settings'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { Skeleton } from '@/ui/Skeleton'
import { Toggle } from '@/ui/Toggle'
import { formatSyncedAt } from './hc.logic'
import { saveHealthConnect, syncHealthConnect } from './hc.run'
import type { SyncOutcome } from './hc.sync'
import { HC_TYPES, type HcStatus, type HcType, type HealthConnectPlugin } from './hc.types'

const TYPE_INFO: Record<HcType, { label: string; hint: string }> = {
  steps: { label: 'Steps', hint: 'Fills the Steps card on Today.' },
  sleep: { label: 'Sleep', hint: 'Fills last night on the Sleep card.' },
  weight: { label: 'Weight', hint: 'Adds weigh-ins from a smart scale.' },
}

type Notice = { tone: 'ok' | 'error'; text: string; settings?: boolean } | null

/**
 * Returned inside an object on purpose: a Capacitor plugin is a Proxy, and resolving a promise
 * with one makes JavaScript look up `.then` on it, which Capacitor reports as "not implemented".
 */
const loadPlugin = async (): Promise<{ plugin: HealthConnectPlugin }> => ({
  plugin: (await import('./hc.plugin')).HealthConnect,
})

/** Short, kind description of what a sync did or why it could not. */
function describeOutcome(o: SyncOutcome): NonNullable<Notice> {
  if (o.state === 'unavailable') {
    return { tone: 'error', text: 'Health Connect is not available on this phone right now.' }
  }
  if (o.state === 'no-access') {
    return {
      tone: 'error',
      text: 'Health Connect has not allowed Daily Tracker to read this yet.',
      settings: true,
    }
  }
  if (o.state === 'error') {
    const names = o.failed.map((t) => TYPE_INFO[t].label.toLowerCase()).join(' and ')
    return { tone: 'error', text: `Could not read ${names || 'your data'}. Try again in a moment.` }
  }
  const parts = [
    o.written.steps > 0 && `${o.written.steps} ${o.written.steps === 1 ? 'day' : 'days'} of steps`,
    o.written.sleep > 0 &&
      `${o.written.sleep} ${o.written.sleep === 1 ? 'night' : 'nights'} of sleep`,
    o.written.weight > 0 &&
      `${o.written.weight} ${o.written.weight === 1 ? 'weigh-in' : 'weigh-ins'}`,
  ].filter(Boolean)
  return { tone: 'ok', text: parts.length > 0 ? `Added ${parts.join(', ')}.` : 'Up to date.' }
}

/** "Health Connect" on the Me page (Android only): connect, choose what to read, sync now. */
export function HealthConnectSection() {
  const { healthConnect: hc } = useSettings()
  const [status, setStatus] = useState<HcStatus | null>(null)
  const [busy, setBusy] = useState<'connect' | 'sync' | `type-${HcType}` | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [now, setNow] = useState(() => Date.now())
  const native = isNative()

  const refresh = useCallback(async () => {
    try {
      setStatus(await (await loadPlugin()).plugin.getStatus())
    } catch {
      setStatus({ status: 'unsupported', granted: [] })
    }
  }, [])

  // Check on open, and again when the person comes back from Health Connect or Google Play.
  useEffect(() => {
    if (!native) return
    let live = true
    const check = async () => {
      let next: HcStatus
      try {
        next = await (await loadPlugin()).plugin.getStatus()
      } catch {
        next = { status: 'unsupported', granted: [] }
      }
      if (live) setStatus(next)
    }
    void check()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [native])

  // Keeps "3 min ago" honest while the page stays open.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  if (!native) {
    return (
      <Card>
        <CardHeader title="Health Connect" />
        <p className="text-sm text-ink-muted">
          Health Connect is part of the Android app. Install it on your phone to bring in steps,
          sleep and weight.
        </p>
      </Card>
    )
  }

  async function connect() {
    setBusy('connect')
    setNotice(null)
    try {
      const { plugin } = await loadPlugin()
      const res = await plugin.requestHealthPermissions({ types: [...HC_TYPES] })
      if (res.granted.length === 0) {
        setNotice({
          tone: 'error',
          text: 'Health Connect did not give access, so nothing was connected. You can allow it in Health Connect.',
          settings: true,
        })
        return
      }
      await saveHealthConnect({
        enabled: true,
        steps: res.granted.includes('steps'),
        sleep: res.granted.includes('sleep'),
        weight: res.granted.includes('weight'),
      })
      const out = await syncHealthConnect({ force: true, full: res.granted })
      setNotice(describeOutcome(out))
      if (res.denied.length > 0 && out.state === 'synced') {
        const names = res.denied.map((t) => TYPE_INFO[t].label.toLowerCase()).join(' and ')
        setNotice({
          tone: 'ok',
          text: `${describeOutcome(out).text} Not allowed: ${names}.`,
          settings: true,
        })
      }
    } catch {
      setNotice({
        tone: 'error',
        text: 'Could not connect to Health Connect. Try again in a moment.',
      })
    } finally {
      setBusy(null)
      void refresh()
    }
  }

  async function syncNow() {
    setBusy('sync')
    setNotice(null)
    try {
      setNotice(describeOutcome(await syncHealthConnect({ force: true })))
    } catch {
      setNotice({ tone: 'error', text: 'Could not sync just now. Try again in a moment.' })
    } finally {
      setBusy(null)
      setNow(Date.now())
    }
  }

  async function setType(type: HcType, on: boolean) {
    setNotice(null)
    if (!on) {
      await saveHealthConnect({ [type]: false })
      return
    }
    setBusy(`type-${type}`)
    try {
      if (!status?.granted.includes(type)) {
        const res = await (await loadPlugin()).plugin.requestHealthPermissions({ types: [type] })
        if (!res.granted.includes(type)) {
          setNotice({
            tone: 'error',
            text: `Health Connect did not allow ${TYPE_INFO[type].label.toLowerCase()}. You can allow it in Health Connect.`,
            settings: true,
          })
          return
        }
      }
      await saveHealthConnect({ [type]: true })
      // A type that was off may have a gap: read its last 30 days.
      setNotice(describeOutcome(await syncHealthConnect({ force: true, full: [type] })))
    } catch {
      setNotice({ tone: 'error', text: 'Could not change that. Try again in a moment.' })
    } finally {
      setBusy(null)
      void refresh()
    }
  }

  async function disconnect() {
    setNotice({
      tone: 'ok',
      text: 'Disconnected. What was already imported stays; Daily Tracker no longer reads Health Connect.',
    })
    await saveHealthConnect({ enabled: false })
  }

  async function openSettings() {
    try {
      await (await loadPlugin()).plugin.openSettings()
    } catch {
      setNotice({
        tone: 'error',
        text: 'Could not open Health Connect. Open it from your phone settings.',
      })
    }
  }

  async function openPlayStore() {
    try {
      await (await loadPlugin()).plugin.openPlayStore()
    } catch {
      setNotice({
        tone: 'error',
        text: 'Could not open Google Play. Search for Health Connect there.',
      })
    }
  }

  const available = status?.status === 'available'
  const syncing = busy === 'sync'

  return (
    <Card>
      <CardHeader
        title="Health Connect"
        subtitle="Let your phone or watch fill in steps, sleep and weight for you."
      />
      <div className="flex flex-col gap-4">
        {status === null && <Skeleton className="h-24 w-full" />}

        {status?.status === 'unsupported' && (
          <p className="text-ink" data-testid="hc-unsupported">
            Health Connect is not available on this phone. It needs Android 9 or newer.
          </p>
        )}

        {status?.status === 'update-required' && (
          <>
            <p className="text-ink" data-testid="hc-update">
              Health Connect is not installed or needs an update. Get it from Google Play, then come
              back here.
            </p>
            <Button className="min-h-12" block onClick={() => void openPlayStore()}>
              <ExternalLink aria-hidden="true" className="size-4" />
              Open Google Play
            </Button>
          </>
        )}

        {available && !hc.enabled && (
          <>
            <p className="text-ink">
              Daily Tracker reads steps, sleep and weight from Health Connect, never writes to it,
              and imports the last 30 days the first time.
            </p>
            <Button
              className="min-h-12"
              block
              loading={busy === 'connect'}
              onClick={() => void connect()}
            >
              Connect
            </Button>
          </>
        )}

        {available && hc.enabled && (
          <>
            <ul aria-label="What to read" className="flex flex-col divide-y divide-line">
              {HC_TYPES.map((type) => {
                const missing = hc[type] && !status.granted.includes(type)
                return (
                  <li key={type} className="flex flex-col py-1">
                    <Toggle
                      className="min-h-12"
                      label={TYPE_INFO[type].label}
                      pressed={hc[type]}
                      onPressedChange={(on) => void setType(type, on)}
                    />
                    <p className="px-1 pb-1 text-sm text-ink-muted">
                      {missing
                        ? 'Not allowed in Health Connect yet, so nothing is read.'
                        : TYPE_INFO[type].hint}
                    </p>
                    {missing && busy !== `type-${type}` && (
                      <Button
                        variant="secondary"
                        className="mb-1 min-h-12 self-start"
                        onClick={() => void setType(type, true)}
                      >
                        Allow {TYPE_INFO[type].label.toLowerCase()}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-col gap-2">
              <p className="text-sm text-ink-muted" data-testid="hc-last-synced">
                Last synced: {formatSyncedAt(now, hc.lastSyncAt)}
              </p>
              <Button
                variant="secondary"
                block
                className="min-h-12"
                aria-busy={syncing || undefined}
                onClick={() => {
                  if (!syncing) void syncNow()
                }}
              >
                <RefreshCw
                  aria-hidden="true"
                  className={syncing ? 'size-4 animate-spin motion-reduce:animate-none' : 'size-4'}
                />
                {syncing ? 'Syncing' : 'Sync now'}
              </Button>
            </div>
          </>
        )}

        {notice && (
          <div className="flex flex-col gap-2">
            <p
              role={notice.tone === 'error' ? 'alert' : 'status'}
              className={notice.tone === 'error' ? 'text-sm text-danger' : 'text-sm text-ink-muted'}
            >
              {notice.text}
            </p>
            {notice.settings && (
              <Button
                variant="secondary"
                className="min-h-12 self-start"
                onClick={() => void openSettings()}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                Open Health Connect
              </Button>
            )}
          </div>
        )}

        {available && hc.enabled && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="min-h-12" onClick={() => void openSettings()}>
              Manage in Health Connect
            </Button>
            <Button variant="ghost" className="min-h-12" onClick={() => void disconnect()}>
              Disconnect
            </Button>
          </div>
        )}

        <p className="flex items-start gap-2 text-sm text-ink-muted">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            What Daily Tracker reads stays on this phone, and goes to your account only if you turn
            on sync. It is never shared with anyone else.
          </span>
        </p>
      </div>
    </Card>
  )
}
