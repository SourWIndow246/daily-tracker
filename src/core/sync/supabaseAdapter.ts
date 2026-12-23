import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isNative } from '../platform'
import { TABLE_NAMES, type RowOf, type TableName } from '../types'
import { isMissingTable, type PullResult, type SyncAdapter, type SyncUser } from './types'
import { isPlausibleCursor, keysetAfter } from './paging'
import { PG_TABLE, toWire } from './wire'

/** Rows requested per page. The server may return fewer (its own max-rows setting). */
const PAGE = 1000

interface SupabaseEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
  /** Where emailed links point. Needed in the Android app, whose own origin is not a real site. */
  VITE_PUBLIC_SITE_URL?: string
}

function isSafeUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

/** Only the public (anon / publishable) key belongs in a browser bundle; refuse anything stronger. */
function isPublicKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return false
  const payload = key.split('.')[1]
  if (!payload) return true // new-style publishable key, not a JWT
  try {
    const role = (
      JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown }
    ).role
    return role === undefined || role === 'anon'
  } catch {
    return false
  }
}

/**
 * The real backend. Returns `null` (local-only mode) when the env vars are absent or unsafe,
 * quietly: a missing config is a normal way to run this app.
 */
export function createSupabaseAdapter(
  env: SupabaseEnv = import.meta.env as SupabaseEnv,
): SyncAdapter | null {
  const url = env.VITE_SUPABASE_URL?.trim()
  const key = env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !key || !isSafeUrl(url) || !isPublicKey(key)) return null
  const site = env.VITE_PUBLIC_SITE_URL?.trim()
  return supabaseAdapterFromClient(
    createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // In the Android app Google sends the user back through a dailytracker:// link, which any app
        // could claim. PKCE makes that link carry only a one-time code, useless without the secret this
        // app kept. The web keeps the default flow so emailed links still open in any browser.
        flowType: isNative() ? 'pkce' : 'implicit',
      },
    }),
    { siteUrl: site && isSafeUrl(site) ? new URL(site).origin : undefined },
  )
}

function toUser(u: { id: string; email?: string | undefined } | null | undefined): SyncUser | null {
  return u ? { id: u.id, email: u.email ?? null } : null
}

/** Exposed so tests can supply a stand-in client; the app uses `createSupabaseAdapter`. */
export function supabaseAdapterFromClient(
  client: SupabaseClient,
  opts: { siteUrl?: string | undefined } = {},
): SyncAdapter {
  const { auth } = client

  async function userId(): Promise<string> {
    const { data } = await auth.getSession()
    if (!data.session) throw new Error('Not signed in')
    return data.session.user.id
  }

  return {
    async signIn(email) {
      const { error } = await auth.signInWithOtp({
        email,
        options: { emailRedirectTo: opts.siteUrl ?? window.location.origin },
      })
      if (error) throw error
    },

    async verifyCode(email, code) {
      // type 'email' is what signInWithOtp({ email }) sends, whether the email shows a link or a code.
      const { error } = await auth.verifyOtp({ email, token: code, type: 'email' })
      if (error) throw error
    },

    async startGoogleSignIn(redirectTo, external) {
      const { data, error } = await auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: external },
      })
      if (error) throw error
      return external ? data.url : null
    },

    async finishOAuth(callbackUrl) {
      const params = new URL(callbackUrl).searchParams
      const failure = params.get('error_description') ?? params.get('error')
      if (failure) throw new Error(failure)
      const code = params.get('code')
      if (!code) throw new Error('Google did not send a sign-in code back.')
      const { error } = await auth.exchangeCodeForSession(code)
      if (error) throw error
    },

    async signOut() {
      const { error } = await auth.signOut()
      if (error) throw error
    },

    async getUser() {
      // Reads the stored session: no network round trip, so it works offline.
      const { data } = await auth.getSession()
      return toUser(data.session?.user)
    },

    onAuthChange(cb) {
      const { data } = auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)))
      return () => data.subscription.unsubscribe()
    },

    async push<T extends TableName>(table: T, rows: RowOf<T>[]) {
      const { error } = await client.from(PG_TABLE[table]).upsert(
        rows.map((r) => toWire(table, r)),
        { onConflict: 'id' },
      )
      if (error) throw error
    },

    async pull(table, since): Promise<PullResult> {
      const rows: unknown[] = []
      let cursor = since
      // Keyset paging on (synced_at, id): offsets shift when rows change mid-pull and would skip rows.
      let after: { syncedAt: number; id: string } | null = null
      for (;;) {
        let q = client.from(PG_TABLE[table]).select('*')
        // First page is inclusive of the cursor: rows sharing it are re-read, harmlessly.
        q = after ? q.or(keysetAfter(after.syncedAt, after.id)) : q.gte('synced_at', since)
        const { data, error } = await q
          .order('synced_at', { ascending: true })
          .order('id', { ascending: true })
          .limit(PAGE)
        if (error) throw error
        // A server may cap pages below PAGE, so only an empty page proves we are done.
        if (data.length === 0) break
        for (const r of data) {
          rows.push(r)
          const { synced_at: s } = r as { synced_at?: unknown }
          if (isPlausibleCursor(s)) cursor = Math.max(cursor, s)
        }
        const last = data[data.length - 1] as { synced_at?: unknown; id?: unknown }
        if (typeof last.synced_at !== 'number' || typeof last.id !== 'string') break
        // No forward progress means the server ignored the filter: stop rather than loop forever.
        if (after && after.syncedAt === last.synced_at && after.id === last.id) break
        after = { syncedAt: last.synced_at, id: last.id }
      }
      return { rows, cursor }
    },

    async deleteAll() {
      const id = await userId()
      // Row-level security already limits this to the caller; the filter makes the intent explicit.
      for (const table of TABLE_NAMES) {
        const { error } = await client.from(PG_TABLE[table]).delete().eq('user_id', id)
        // A table the server never had holds nothing to delete.
        if (error && !isMissingTable(error)) throw error
      }
    },
  }
}
