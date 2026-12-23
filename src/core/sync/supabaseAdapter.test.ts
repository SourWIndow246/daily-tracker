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

  it('still builds an adapter when the public site URL is unusable', () => {
    const adapter = createSupabaseAdapter({
      VITE_SUPABASE_URL: 'https://abc.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc',
      VITE_PUBLIC_SITE_URL: 'javascript:alert(1)',
    })
    expect(adapter).not.toBeNull()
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
function fakeClient(pages: Record<string, unknown>[][] = [[]], missing?: string) {
  const calls: {
    upsert: unknown[]
    deleted: string[]
    gte: unknown[][]
    or: string[]
    orders: string[]
    limits: number[]
  } = { upsert: [], deleted: [], gte: [], or: [], orders: [], limits: [] }
  let page = 0
  const from = (table: string) => ({
    upsert: (rows: unknown, options: unknown) => {
      calls.upsert.push([table, rows, options])
      return Promise.resolve({ error: null })
    },
    select: () => {
      const q = {
        gte: (col: string, v: number) => (calls.gte.push([col, v]), q),
        or: (f: string) => (calls.or.push(f), q),
        order: (col: string) => (calls.orders.push(col), q),
        limit: (n: number) => {
          calls.limits.push(n)
          return Promise.resolve({ data: pages[page++] ?? [], error: null })
        },
      }
      return q
    },
    delete: () => ({
      eq: (col: string, v: string) => {
        calls.deleted.push(`${table}:${col}=${v}`)
        const error = table === missing ? { code: 'PGRST205', message: 'no such table' } : null
        return Promise.resolve({ error })
      },
    }),
  })
  const auth = {
    getSession: () =>
      Promise.resolve({ data: { session: { user: { id: 'u1', email: 'me@example.com' } } } }),
    signInWithOtp: vi.fn(() => Promise.resolve({ error: null })),
    verifyOtp: vi.fn((): Promise<{ error: Error | null }> => Promise.resolve({ error: null })),
    signOut: vi.fn(() => Promise.resolve({ error: null })),
    signInWithOAuth: vi.fn((): Promise<{ data: { url: string | null }; error: Error | null }> =>
      Promise.resolve({
        data: { url: 'https://accounts.google.com/o/oauth2/auth?x=1' },
        error: null,
      }),
    ),
    exchangeCodeForSession: vi.fn((): Promise<{ error: Error | null }> =>
      Promise.resolve({ error: null }),
    ),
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

  it('pages by keyset on (synced_at, id) and stops only on an empty page', async () => {
    const id = (n: number) => `0190a1a0-0000-7000-8000-${String(n).padStart(12, '0')}`
    // The server may cap pages below our limit, so a short page must not end the pull.
    const { client, calls } = fakeClient([
      [
        { id: id(1), synced_at: 10 },
        { id: id(2), synced_at: 10 },
      ],
      [{ id: id(3), synced_at: 25, user_id: 'u1' }],
      [],
    ])
    const res = await supabaseAdapterFromClient(client).pull('habits', 7)
    expect(calls.gte).toEqual([['synced_at', 7]])
    expect(calls.or).toEqual([
      `synced_at.gt.10,and(synced_at.eq.10,id.gt.${id(2)})`,
      `synced_at.gt.25,and(synced_at.eq.25,id.gt.${id(3)})`,
    ])
    expect(calls.orders).toEqual(['synced_at', 'id', 'synced_at', 'id', 'synced_at', 'id'])
    expect(calls.limits).toEqual([1000, 1000, 1000])
    expect(res.rows).toHaveLength(3)
    expect(res.cursor).toBe(25)
  })

  it('ignores implausible synced_at values when moving the cursor', async () => {
    const id = (n: number) => `0190a1a0-0000-7000-8000-${String(n).padStart(12, '0')}`
    const future = Date.now() + 60 * 60_000
    const { client } = fakeClient([
      [
        { id: id(1), synced_at: 30 },
        { id: id(2), synced_at: future },
        { id: id(3), synced_at: 'junk' },
      ],
      [],
    ])
    const res = await supabaseAdapterFromClient(client).pull('habits', 7)
    expect(res.cursor).toBe(30)
    expect(res.rows).toHaveLength(3)
  })

  it('keeps the cursor where it was when nothing came back', async () => {
    const { client } = fakeClient([[]])
    expect((await supabaseAdapterFromClient(client).pull('tasks', 42)).cursor).toBe(42)
  })

  it('deletes only the signed-in user rows from every table', async () => {
    const { client, calls } = fakeClient()
    await supabaseAdapterFromClient(client).deleteAll()
    expect(calls.deleted).toHaveLength(22)
    expect(calls.deleted.every((d) => d.endsWith('user_id=u1'))).toBe(true)
  })

  it('deletes the rest when the server lacks a table', async () => {
    const { client, calls } = fakeClient([[]], 'habits')
    await supabaseAdapterFromClient(client).deleteAll()
    expect(calls.deleted).toHaveLength(22)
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

  it('sends the magic link to the configured public site URL when there is one', async () => {
    const { client, auth } = fakeClient()
    await supabaseAdapterFromClient(client, { siteUrl: 'https://daily.example' }).signIn('a@b.co')
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'a@b.co',
      options: { emailRedirectTo: 'https://daily.example' },
    })
  })

  it('verifies an emailed code as an email OTP', async () => {
    const { client, auth } = fakeClient()
    await supabaseAdapterFromClient(client).verifyCode('me@example.com', '123456')
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: 'me@example.com',
      token: '123456',
      type: 'email',
    })
  })

  it('starts Google sign-in in the page on the web (no URL handed back)', async () => {
    const { client, auth } = fakeClient()
    const url = await supabaseAdapterFromClient(client).startGoogleSignIn(
      'https://daily.example',
      false,
    )
    expect(url).toBeNull()
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'https://daily.example', skipBrowserRedirect: false },
    })
  })

  it('hands back the Google URL for an external browser tab in the app', async () => {
    const { client, auth } = fakeClient()
    const url = await supabaseAdapterFromClient(client).startGoogleSignIn(
      'dailytracker://auth-callback',
      true,
    )
    expect(url).toBe('https://accounts.google.com/o/oauth2/auth?x=1')
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'dailytracker://auth-callback', skipBrowserRedirect: true },
    })
  })

  it('throws when Google sign-in cannot start (for example, the provider is off)', async () => {
    const { client, auth } = fakeClient()
    auth.signInWithOAuth.mockResolvedValueOnce({
      data: { url: null },
      error: new Error('Unsupported provider: provider is not enabled'),
    })
    await expect(
      supabaseAdapterFromClient(client).startGoogleSignIn('https://daily.example', false),
    ).rejects.toThrow(/not enabled/)
  })

  it('finishes an external sign-in by exchanging the code from the callback', async () => {
    const { client, auth } = fakeClient()
    await supabaseAdapterFromClient(client).finishOAuth('dailytracker://auth-callback?code=abc123')
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc123')
  })

  it('reports an error sent back by Google and never exchanges', async () => {
    const { client, auth } = fakeClient()
    await expect(
      supabaseAdapterFromClient(client).finishOAuth(
        'dailytracker://auth-callback?error=access_denied&error_description=User+cancelled',
      ),
    ).rejects.toThrow('User cancelled')
    await expect(
      supabaseAdapterFromClient(client).finishOAuth('dailytracker://auth-callback'),
    ).rejects.toThrow(/did not send a sign-in code/)
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('throws when the code is refused', async () => {
    const { client, auth } = fakeClient()
    auth.verifyOtp.mockResolvedValueOnce({ error: new Error('Token has expired or is invalid') })
    await expect(
      supabaseAdapterFromClient(client).verifyCode('me@example.com', '000000'),
    ).rejects.toThrow(/expired or is invalid/)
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
