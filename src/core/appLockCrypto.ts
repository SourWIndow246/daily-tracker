import type { AppLock } from './types'

/** OWASP-range cost for PBKDF2-HMAC-SHA256; the count is stored with the hash so it can be raised later. */
export const PBKDF2_ITERATIONS = 210_000
export const PIN_MIN = 4
export const PIN_MAX = 6

export const isValidPin = (pin: string): boolean =>
  pin.length >= PIN_MIN && pin.length <= PIN_MAX && /^\d+$/.test(pin)

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return new Uint8Array(bits)
}

/** Equal-length byte compare that does not stop at the first difference. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

/** Fresh lock record for a PIN: random 16-byte salt, PBKDF2-SHA256 hash. Counters start at zero. */
export async function createAppLock(
  pin: string,
  options: Partial<Pick<AppLock, 'lockAfterMinutes' | 'biometric'>> = {},
): Promise<AppLock> {
  if (!isValidPin(pin)) throw new Error('A PIN is 4 to 6 digits.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(pin, salt, PBKDF2_ITERATIONS)
  return {
    salt: toBase64(salt),
    hash: toBase64(hash),
    iterations: PBKDF2_ITERATIONS,
    length: pin.length,
    lockAfterMinutes: options.lockAfterMinutes ?? 0,
    biometric: options.biometric ?? false,
    failed: 0,
    lockedUntil: 0,
  }
}

/** Whether `pin` matches the stored hash. Never throws on a malformed record: that is just "no". */
export async function verifyPin(
  pin: string,
  lock: Pick<AppLock, 'salt' | 'hash' | 'iterations'>,
): Promise<boolean> {
  try {
    const derived = await derive(pin, fromBase64(lock.salt), lock.iterations)
    return constantTimeEqual(derived, fromBase64(lock.hash))
  } catch {
    return false
  }
}
