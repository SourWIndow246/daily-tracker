import { describe, expect, it, vi } from 'vitest'
import { runSync, type HcStore, type SyncDeps } from './hc.sync'
import type { HealthConnectSettings } from './hc.types'

const hc = (o: Partial<HealthConnectSettings> = {}): HealthConnectSettings => ({
  enabled: true,
  steps: true,
  sleep: true,
  weight: true,
  lastSyncAt: null,
  ...o,
})

function setup(settings: HealthConnectSettings, plugin: Partial<SyncDeps['plugin']> = {}) {
  const store: HcStore = {
    stepsIn: vi.fn(() => Promise.resolve(new Map())),
    sleepIn: vi.fn(() => Promise.resolve(new Map())),
    weightsIn: vi.fn(() => Promise.resolve([])),
    writeSteps: vi.fn(() => Promise.resolve()),
    writeSleep: vi.fn(() => Promise.resolve()),
    writeWeights: vi.fn(() => Promise.resolve()),
  }
  const save = vi.fn(() => Promise.resolve())
  const deps: SyncDeps = {
    plugin: {
      getStatus: () =>
        Promise.resolve({ status: 'available', granted: ['steps', 'sleep', 'weight'] }),
      readSteps: () => Promise.resolve({ days: [{ date: '2025-03-10', steps: 4000 }] }),
      readSleep: () => Promise.resolve({ sessions: [] }),
      readWeight: () => Promise.resolve({ records: [] }),
      ...plugin,
    },
    store,
    load: () => Promise.resolve(settings),
    save,
    now: () => 5_000_000,
    today: () => '2025-03-10',
  }
  return { deps, store, save }
}

describe('runSync', () => {
  it('does nothing when not connected', async () => {
    const { deps, store } = setup(hc({ enabled: false }))
    expect((await runSync(deps)).state).toBe('off')
    expect(store.writeSteps).not.toHaveBeenCalled()
  })
  it('skips inside the throttle unless forced', async () => {
    const { deps } = setup(hc({ lastSyncAt: 4_900_000 }))
    expect((await runSync(deps)).state).toBe('skipped')
    expect((await runSync(deps, { force: true })).state).toBe('synced')
  })
  it('writes new rows and records the sync time', async () => {
    const { deps, store, save } = setup(hc())
    const out = await runSync(deps)
    expect(out.state).toBe('synced')
    expect(out.written.steps).toBe(1)
    expect(store.writeSteps).toHaveBeenCalledWith([
      { date: '2025-03-10', steps: 4000, source: 'health-connect' },
    ])
    expect(save).toHaveBeenCalledWith({ lastSyncAt: 5_000_000 })
  })
  it('never overwrites a manual day', async () => {
    const { deps, store } = setup(hc())
    vi.mocked(store.stepsIn).mockResolvedValue(
      new Map([['2025-03-10', { steps: 1, source: 'manual' as const }]]),
    )
    await runSync(deps)
    expect(store.writeSteps).not.toHaveBeenCalled()
  })
  it('reports unavailable and no-access without reading', async () => {
    const a = setup(hc(), {
      getStatus: () => Promise.resolve({ status: 'update-required', granted: [] }),
    })
    const r = await runSync(a.deps)
    expect(r.state).toBe('unavailable')
    expect(r.availability).toBe('update-required')
    const b = setup(hc(), {
      getStatus: () => Promise.resolve({ status: 'available', granted: [] }),
    })
    expect((await runSync(b.deps)).state).toBe('no-access')
    expect(b.save).not.toHaveBeenCalled()
  })
  it('skips types that are not allowed but still syncs the rest', async () => {
    const { deps, save } = setup(hc(), {
      getStatus: () => Promise.resolve({ status: 'available', granted: ['steps'] }),
    })
    const out = await runSync(deps)
    expect(out.state).toBe('synced')
    expect(out.missing).toEqual(['sleep', 'weight'])
    expect(save).toHaveBeenCalled()
  })
  it('a failing type does not stop the others and does not advance the sync time', async () => {
    const { deps, save } = setup(hc(), { readSleep: () => Promise.reject(new Error('x')) })
    const out = await runSync(deps)
    expect(out.state).toBe('error')
    expect(out.failed).toEqual(['sleep'])
    expect(out.written.steps).toBe(1)
    expect(save).not.toHaveBeenCalled()
  })
  it('runs one sync at a time', async () => {
    const { deps } = setup(hc())
    const read = vi.spyOn(deps.plugin, 'readSteps')
    await Promise.all([runSync(deps, { force: true }), runSync(deps, { force: true })])
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('queues a follow-up with the union of full types when asked mid-sync', async () => {
    const lastSyncAt = Date.UTC(2025, 2, 9, 12)
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => {
      release = r
    })
    const { deps } = setup(hc({ lastSyncAt }))
    const starts: string[] = []
    deps.plugin.readSteps = async (range) => {
      starts.push(range.startDate)
      if (starts.length === 1) await gate
      return { days: [] }
    }
    const weightStarts: string[] = []
    deps.plugin.readWeight = (range) => {
      weightStarts.push(range.startDate)
      return Promise.resolve({ records: [] })
    }
    const auto = runSync(deps, { force: true })
    const a = runSync(deps, { full: ['steps'] })
    const b = runSync(deps, { full: ['weight'] })
    release()
    await Promise.all([auto, a, b])
    // The automatic run was incremental; the follow-up re-read the whole window, once.
    expect(starts).toEqual(['2025-03-07', '2025-02-09'])
    expect(weightStarts).toEqual(['2025-03-07', '2025-02-09'])
    expect(await a).toBe(await b)
  })
})
