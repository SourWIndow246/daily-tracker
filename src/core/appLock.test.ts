import { beforeEach, describe, expect, it } from 'vitest'
import { backAction } from '@/app/backAction'
import { buildExport, parseImport } from '@/features/settings/dataTransfer'
import { db } from './db'
import {
  PBKDF2_ITERATIONS,
  constantTimeEqual,
  createAppLock,
  isValidPin,
  verifyPin,
} from './appLockCrypto'
import {
  afterWrongTry,
  formatWait,
  lockDueOnReturn,
  lockOnHide,
  lockoutMs,
  remainingWaitMs,
  triesLeft,
} from './appLockPolicy'
import { appLockSchema, settingsSchema } from './schema'
import { DEFAULT_SETTINGS, getSettings, setSettings } from './settings'

describe('PIN hashing', () => {
  it('stores a salted PBKDF2 hash, never the PIN, and verifies it', async () => {
    const lock = await createAppLock('2468')
    expect(lock.iterations).toBeGreaterThanOrEqual(100_000)
    expect(lock.iterations).toBe(PBKDF2_ITERATIONS)
    expect(atob(lock.salt)).toHaveLength(16)
    expect(atob(lock.hash)).toHaveLength(32)
    expect(JSON.stringify(lock)).not.toContain('2468')
    expect(lock.length).toBe(4)
    expect(await verifyPin('2468', lock)).toBe(true)
    expect(await verifyPin('2469', lock)).toBe(false)
    expect(await verifyPin('246', lock)).toBe(false)
    expect(await verifyPin('', lock)).toBe(false)
  })

  it('uses a fresh random salt each time', async () => {
    const [a, b] = await Promise.all([createAppLock('1234'), createAppLock('1234')])
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
  })

  it('rejects PINs that are not 4 to 6 digits', async () => {
    for (const bad of ['', '123', '1234567', '12a4', '12 4', '١٢٣٤']) {
      expect(isValidPin(bad)).toBe(false)
      await expect(createAppLock(bad)).rejects.toThrow()
    }
    for (const ok of ['1234', '12345', '123456', '0000']) expect(isValidPin(ok)).toBe(true)
  })

  it('treats a damaged record as a wrong PIN instead of throwing', async () => {
    expect(await verifyPin('1234', { salt: '!!!', hash: '%%%', iterations: 100_000 })).toBe(false)
  })

  it('compares bytes without stopping early', () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true)
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false)
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2]))).toBe(false)
    expect(constantTimeEqual(new Uint8Array([]), new Uint8Array([]))).toBe(true)
  })
})

describe('wrong-PIN lockout', () => {
  it('pauses every fifth wrong try for 30 seconds, then longer', () => {
    expect([1, 2, 3, 4, 6, 9].map(lockoutMs)).toEqual([0, 0, 0, 0, 0, 0])
    expect(lockoutMs(5)).toBe(30_000)
    expect(lockoutMs(10)).toBe(60_000)
    expect(lockoutMs(15)).toBe(120_000)
    expect(lockoutMs(500)).toBe(15 * 60_000) // capped
  })

  it('counts tries and starts the wait on the fifth', async () => {
    let lock = await createAppLock('1234')
    const t0 = 1_000_000
    for (let i = 1; i <= 4; i++) {
      lock = afterWrongTry(lock, t0)
      expect(lock.lockedUntil).toBe(0)
      expect(triesLeft(lock.failed)).toBe(5 - i)
    }
    lock = afterWrongTry(lock, t0)
    expect(lock.failed).toBe(5)
    expect(lock.lockedUntil).toBe(t0 + 30_000)
    expect(remainingWaitMs(lock, t0 + 10_000)).toBe(20_000)
    expect(remainingWaitMs(lock, t0 + 31_000)).toBe(0)
  })

  it('does not let a clock set far back stretch the wait past the maximum', () => {
    expect(remainingWaitMs({ lockedUntil: 10 ** 13 }, 0)).toBe(15 * 60_000)
  })

  it('formats the countdown', () => {
    expect(formatWait(27_000)).toBe('0:27')
    expect(formatWait(26_200)).toBe('0:27')
    expect(formatWait(60_000)).toBe('1:00')
    expect(formatWait(125_000)).toBe('2:05')
  })
})

describe('lock after', () => {
  it('locks on leaving only for Immediately', () => {
    expect(lockOnHide(0)).toBe(true)
    expect(lockOnHide(1)).toBe(false)
    expect(lockOnHide(5)).toBe(false)
  })

  it('locks on return once the time away reaches the setting', () => {
    const t = 1_000_000
    expect(lockDueOnReturn(0, t, t)).toBe(true)
    expect(lockDueOnReturn(1, t, t + 59_999)).toBe(false)
    expect(lockDueOnReturn(1, t, t + 60_000)).toBe(true)
    expect(lockDueOnReturn(5, t, t + 4 * 60_000)).toBe(false)
    expect(lockDueOnReturn(5, t, t + 5 * 60_000)).toBe(true)
  })

  it('treats a clock that went backwards as long enough', () => {
    expect(lockDueOnReturn(5, 1_000_000, 900_000)).toBe(true)
  })
})

describe('Android back on the lock screen', () => {
  it('only ever leaves the app, whatever the history', () => {
    for (const hasHistory of [true, false]) {
      expect(backAction({ pathname: '/settings/lock', hasHistory, locked: true })).toBe('minimize')
    }
    expect(backAction({ pathname: '/habits', hasHistory: true, locked: false })).toBe('back')
  })
})

describe('settings', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })

  it('is off by default', async () => {
    expect(DEFAULT_SETTINGS.appLock).toBeNull()
    expect((await getSettings()).appLock).toBeNull()
  })

  it('validates the stored shape', async () => {
    const lock = await createAppLock('1234', { lockAfterMinutes: 5 })
    expect(appLockSchema.safeParse(lock).success).toBe(true)
    expect(settingsSchema.safeParse({ appLock: null }).success).toBe(true)
    for (const bad of [
      { ...lock, iterations: 1000 },
      { ...lock, length: 3 },
      { ...lock, length: 7 },
      { ...lock, lockAfterMinutes: 2 },
      { ...lock, failed: -1 },
      { ...lock, salt: '' },
      { ...lock, biometric: 'yes' },
    ]) {
      expect(appLockSchema.safeParse(bad).success).toBe(false)
      await expect(setSettings({ appLock: bad as never })).rejects.toThrow()
    }
  })

  it('saves, reads back and clears the lock', async () => {
    const lock = await createAppLock('13579')
    await setSettings({ appLock: lock })
    expect((await getSettings()).appLock).toEqual(lock)
    await setSettings({ appLock: null })
    expect((await getSettings()).appLock).toBeNull()
  })

  it('never travels in a backup, and an imported file cannot set it', async () => {
    await setSettings({ appLock: await createAppLock('2222'), name: 'Alex' })
    const file = await buildExport()
    expect(file.settings).not.toHaveProperty('appLock')
    expect(JSON.stringify(file)).not.toContain('"salt"')

    const lock = await createAppLock('3333')
    const parsed = parseImport(
      JSON.stringify({ ...file, settings: { appLock: lock, name: 'B' } }),
      1,
    )
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.file.settings).toEqual({ name: 'B' })
  })
})
