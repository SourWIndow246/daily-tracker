import type { RowOf, TableName } from '../types'
import type { PullResult, SyncAdapter, SyncUser } from './types'

/** Copy of a row without one key (keeps the unused value out of destructuring). */
function omit(row: object, key: string): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...row }
  delete copy[key]
  return copy
}

type StoredRow = Record<string, unknown> & { id: string; updatedAt: number; syncedAt: number }

/**
 * In-memory stand-in for the Supabase backend, shared by any number of "devices".
 * It mimics the server rules that matter to the engine: per-user isolation (RLS), a server-side
 * cursor that only ever grows, and last-write-wins on `updatedAt`. Used by tests; never in the app.
 */
export interface MemoryBackend {
  /** Set false to make every call fail like a dropped connection. */
  online: boolean
  /** Runs after a push has been accepted but before it resolves: lets a test edit mid-sync. */
  onPush: (() => Promise<void> | void) | null
  pushCalls: number
  /** Row ids the "database" refuses (like a CHECK violation). A batch containing one fails whole. */
  rejectIds: Set<string>
  /** Tables this "server" has not been given yet: any use of one fails as PostgREST does. */
  missing: Set<TableName>
  /** Plant a raw row exactly as given (e.g. a malformed one). */
  inject(userId: string, table: TableName, row: Record<string, unknown>): void
  /** Rows currently stored for a user. */
  rows(userId: string, table: TableName): Record<string, unknown>[]
  /** A new device (its own auth state) attached to this backend. */
  device(): MemoryAdapter
}

/** The only code the in-memory backend accepts. */
export const MEMORY_VALID_CODE = '123456'
/** The account a stand-in Google sign-in signs into. */
export const MEMORY_GOOGLE_EMAIL = 'alex@example.com'

export interface MemoryAdapter extends SyncAdapter {
  /** Test helper: the user this device is signed in as. */
  currentUser(): SyncUser | null
  /** Test helper: sign in as any email instantly, skipping the emailed link or code. */
  signInAs(email: string): Promise<void>
}

export function createMemoryBackend(): MemoryBackend {
  const store = new Map<string, Map<TableName, Map<string, StoredRow>>>()
  let clock = 0

  const tableOf = (userId: string, table: TableName) => {
    let user = store.get(userId)
    if (!user) store.set(userId, (user = new Map()))
    let t = user.get(table)
    if (!t) user.set(table, (t = new Map()))
    return t
  }

  const backend: MemoryBackend = {
    online: true,
    onPush: null,
    pushCalls: 0,
    rejectIds: new Set(),
    missing: new Set(),
    inject(userId, table, row) {
      const id = String(row.id ?? `raw-${++clock}`)
      tableOf(userId, table).set(id, {
        ...row,
        id,
        updatedAt: Number(row.updatedAt ?? 0),
        syncedAt: ++clock,
      })
    },
    rows(userId, table) {
      return [...tableOf(userId, table).values()].map((r) => omit(r, 'syncedAt'))
    },
    device() {
      let user: SyncUser | null = null
      const listeners = new Set<(u: SyncUser | null) => void>()
      const emit = () => listeners.forEach((fn) => fn(user))
      const need = (): SyncUser => {
        if (!backend.online) throw new Error('Network request failed')
        if (!user) throw new Error('Not signed in')
        return user
      }
      const has = (table: TableName) => {
        if (backend.missing.has(table))
          throw Object.assign(
            new Error(`Could not find the table '${table}' in the schema cache`),
            {
              code: 'PGRST205',
            },
          )
      }
      return {
        currentUser: () => user,
        // The real flow emails a magic link; here "clicking it" is instant.
        signIn(email) {
          user = { id: `user:${email}`, email }
          emit()
          return Promise.resolve()
        },
        verifyCode(email, code) {
          if (code !== MEMORY_VALID_CODE) {
            return Promise.reject(new Error('Token has expired or is invalid'))
          }
          user = { id: `user:${email}`, email }
          emit()
          return Promise.resolve()
        },
        signInAs(email) {
          user = { id: `user:${email}`, email }
          emit()
          return Promise.resolve()
        },
        // Google: in-page sign-in is instant; external returns a stand-in URL that finishOAuth accepts.
        startGoogleSignIn(redirectTo, external) {
          if (external) {
            return Promise.resolve(
              `https://accounts.google.test/auth?redirect_to=${encodeURIComponent(redirectTo)}`,
            )
          }
          user = { id: 'user:google', email: MEMORY_GOOGLE_EMAIL }
          emit()
          return Promise.resolve(null)
        },
        finishOAuth(callbackUrl) {
          if (!new URL(callbackUrl).searchParams.get('code')) {
            return Promise.reject(new Error('No sign-in code in the callback'))
          }
          user = { id: 'user:google', email: MEMORY_GOOGLE_EMAIL }
          emit()
          return Promise.resolve()
        },
        signOut() {
          user = null
          emit()
          return Promise.resolve()
        },
        getUser: () => Promise.resolve(user),
        onAuthChange(cb) {
          listeners.add(cb)
          return () => listeners.delete(cb)
        },
        async push<T extends TableName>(table: T, rows: RowOf<T>[]) {
          const u = need()
          has(table)
          backend.pushCalls++
          const t = tableOf(u.id, table)
          // Like one SQL statement: a refused row fails the whole batch and stores nothing.
          if (rows.some((r) => backend.rejectIds.has(r.id))) {
            throw Object.assign(new Error('new row violates check constraint'), { code: '23514' })
          }
          for (const row of rows) {
            if (row.userId !== u.id) throw new Error('Row violates row-level security')
            const existing = t.get(row.id)
            if (existing && row.updatedAt < existing.updatedAt) continue // server-side LWW guard
            t.set(row.id, {
              ...omit(structuredClone(row), 'dirty'),
              id: row.id,
              updatedAt: row.updatedAt,
              syncedAt: ++clock,
            })
          }
          await backend.onPush?.()
        },
        async pull(table, since): Promise<PullResult> {
          const u = need()
          has(table)
          const hits = [...tableOf(u.id, table).values()].filter((r) => r.syncedAt >= since)
          const cursor = hits.reduce((max, r) => Math.max(max, r.syncedAt), since)
          return { rows: hits.map((r) => structuredClone(omit(r, 'syncedAt'))), cursor }
        },
        deleteAll() {
          const u = need()
          store.delete(u.id)
          return Promise.resolve()
        },
      }
    },
  }
  return backend
}
