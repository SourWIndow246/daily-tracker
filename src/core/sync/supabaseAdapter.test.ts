import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { RowOf } from '../types'
import { createSupabaseAdapter, supabaseAdapterFromClient } from './supabaseAdapter'

describe('createSupabaseAdapter (environment gate)', () => {
  it('returns null, without touching the console, when the variables are missing', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(createSupabaseAdapter({})).toBeNull()
    expect(createSupabaseAdapter({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull()
    expect(createSupabaseAdapter({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull()
    expect(log).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('refuses a non-https URL (other than localhost) and a secret-looking key', () => {
    const anon = 'sb_publishable_abc'
    expect(
      createSupabaseAdapter({
        VITE_SUPABASE_URL: 'http://evil.example',
        VITE_SUPABASE_ANON_KEY: anon,
      }),
    ).toBeNull()
    expect(
      createSupabaseAdapter({
        VITE_SUPABASE_URL: 'https://x.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'sb_secret_abc',
      }),
    ).toBeNull()
  })

  it('builds an adapter for a valid https URL and publishable key', () => {
    const adapter = createSupabaseAdapter({
      VITE_SUPABASE_URL: 'https://abc.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc',
    })
    expect(adapter).not.toBeNull()
  })
})

// A hand-rolled stand-in for the slice of the supabase-js client the adapter uses.
function fakeClient(pages: Record<string, unknown>[][] = [[]]) {
  const calls: { upsert: unknown[]; deleted: string[]; filters: unknown[][]; ranges: number[][] } =
    {
      upsert: [],
      deleted: [],
      filters: [],
      ranges: [],
    }
  let page = 0
  const from = (table: string) => ({
    upsert: (rows: unknown, options: unknown) => {
      calls.upsert.push([table, rows, options])
      return Promise.resolve({ error: null })
    },
    select: () => {
      const q = {
        gte: (col: string, v: number) => (calls.filters.push([col, v]), q),
        order: () => q,
        range: (a: number, b: number) => {
          calls.ranges.push([a, b])
          return Promise.resolve({ data: pages[page++] ?? [], error: null })
        },
      }
      return q
    },
    delete: () => ({
      eq: (col: string, v: string) => {
        calls.deleted.push(`${table}:${col}=${v}`)
        return Promise.resolve({ error: null })
      },
    }),
  })
  const auth = {
    getSession: () =>
      Promise.resolve({ data: { session: { user: { id: 'u1', email: 'me@example.com' } } } }),
    signInWithOtp: vi.fn(() => Promise.resolve({ error: null })),
    signOut: vi.fn(() => Promise.resolve({ error: null })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
  }
  return { client: { from, auth } as unknown as SupabaseClient, calls, auth }
}

describe('supabase adapter transport', () => {
  const habit = {
    id: '0190a1a0-0000-7000-8000-000000000001',
    userId: 'u1',
    createdAt: 1,
    updatedAt: 2,
    deletedAt: null,
    dirty: 1,
    name: 'Read',
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
  } as RowOf<'habits'>

  it('upserts snake_case rows on id and never sends dirty', async () => {
    const { client, calls } = fakeClient()
    await supabaseAdapterFromClient(client).push('habits', [habit])
    const [table, rows, options] = calls.upsert[0] as [string, Record<string, unknown>[], unknown]
    expect(table).toBe('habits')
    expect(options).toEqual({ onConflict: 'id' })
    expect(rows[0]).toMatchObject({ user_id: 'u1', updated_at: 2, sort_order: 0 })
    expect(rows[0]).not.toHaveProperty('dirty')
  })

  it('pulls inclusively from the cursor, pages through results and returns the max cursor', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => ({ id: `a${i}`, synced_at: 10 }))
    const { client, calls } = fakeClient([full, [{ id: 'z', synced_at: 25, user_id: 'u1' }]])
    const res = await supabaseAdapterFromClient(client).pull('habits', 7)
    expect(calls.filters[0]).toEqual(['synced_at', 7])
    expect(calls.ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(res.rows).toHaveLength(1001)
    expect(res.cursor).toBe(25)
  })

  it('keeps the cursor where it was when nothing came back', async () => {
    const { client } = fakeClient([[]])
    expect((await supabaseAdapterFromClient(client).pull('tasks', 42)).cursor).toBe(42)
  })

  it('deletes only the signed-in user rows from every table', async () => {
    const { client, calls } = fakeClient()
    await supabaseAdapterFromClient(client).deleteAll()
    expect(calls.deleted).toHaveLength(10)
    expect(calls.deleted.every((d) => d.endsWith('user_id=u1'))).toBe(true)
  })

  it('reads the user from the local session and sends the magic link back to this origin', async () => {
    const { client, auth } = fakeClient()
    const adapter = supabaseAdapterFromClient(client)
    expect(await adapter.getUser()).toEqual({ id: 'u1', email: 'me@example.com' })
    await adapter.signIn('me@example.com')
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'me@example.com',
      options: { emailRedirectTo: window.location.origin },
    })
  })

  it('throws the server error so the controller can show it', async () => {
    const { client } = fakeClient()
    const failing = {
      ...client,
      from: () => ({ upsert: () => Promise.resolve({ error: new Error('boom') }) }),
    } as unknown as SupabaseClient
    await expect(supabaseAdapterFromClient(failing).push('habits', [habit])).rejects.toThrow('boom')
  })
})
