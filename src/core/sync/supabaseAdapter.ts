import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { TABLE_NAMES, type RowOf, type TableName } from '../types'
import type { PullResult, SyncAdapter, SyncUser } from './types'
import { PG_TABLE, toWire } from './wire'

/** PostgREST returns at most 1000 rows per request, so pulls page in blocks of this size. */
const PAGE = 1000

interface SupabaseEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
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
  return supabaseAdapterFromClient(
    createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }),
  )
}

function toUser(u: { id: string; email?: string | undefined } | null | undefined): SyncUser | null {
  return u ? { id: u.id, email: u.email ?? null } : null
}

/** Exposed so tests can supply a stand-in client; the app uses `createSupabaseAdapter`. */
export function supabaseAdapterFromClient(client: SupabaseClient): SyncAdapter {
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
        options: { emailRedirectTo: window.location.origin },
      })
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
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await client
          .from(PG_TABLE[table])
          .select('*')
          .gte('synced_at', since) // inclusive: rows sharing the last cursor are re-read, harmlessly
          .order('synced_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + PAGE - 1)
        if (error) throw error
        for (const r of data) {
          rows.push(r)
          const s = (r as { synced_at?: unknown }).synced_at
          if (typeof s === 'number') cursor = Math.max(cursor, s)
        }
        if (data.length < PAGE) break
      }
      return { rows, cursor }
    },

    async deleteAll() {
      const id = await userId()
      // Row-level security already limits this to the caller; the filter makes the intent explicit.
      for (const table of TABLE_NAMES) {
        const { error } = await client.from(PG_TABLE[table]).delete().eq('user_id', id)
        if (error) throw error
      }
    },
  }
}
