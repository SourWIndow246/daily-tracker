import type { RowOf, TableName } from '../types'

export interface SyncUser {
  id: string
  email: string | null
}

/**
 * The server has not been given this table yet: a migration is still to be applied there. PostgREST
 * says so from its schema cache (PGRST205), Postgres itself with 42P01.
 */
export function isMissingTable(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    (e.code === 'PGRST205' || e.code === '42P01')
  )
}

/** What `pull` returns: raw (unvalidated) rows plus the server cursor to resume from. */
export interface PullResult {
  rows: unknown[]
  /** Highest server cursor among `rows`; equals `since` when nothing came back. */
  cursor: number
}

/**
 * The transport the engine talks to. Rows travel in the app's own (camelCase) shape without `dirty`;
 * the adapter alone knows about column names and the network.
 */
export interface SyncAdapter {
  /** Which server this talks to. Rows count as uploaded only for the server that confirmed them. */
  readonly server?: string | undefined
  signIn(email: string): Promise<void>
  /** Finish a sign-in with the code from the email (6 to 10 digits). Rejects if wrong or expired. */
  verifyCode(email: string, code: string): Promise<void>
  /** "Continue with Google": the page itself goes to Google and comes back to `redirectTo`. */
  startGoogleSignIn(redirectTo: string): Promise<void>
  signOut(): Promise<void>
  getUser(): Promise<SyncUser | null>
  /** Fires on sign-in and sign-out (also when a magic link is opened). Returns an unsubscribe. */
  onAuthChange(cb: (user: SyncUser | null) => void): () => void
  /** Upsert rows. Must be idempotent; the server keeps the row with the newer `updatedAt`. */
  push<T extends TableName>(table: T, rows: RowOf<T>[]): Promise<void>
  /** Rows changed on the server at or after `since` (inclusive: callers merge idempotently). */
  pull(table: TableName, since: number): Promise<PullResult>
  /** Remove every row of the signed-in user from the server. */
  deleteAll(): Promise<void>
}
