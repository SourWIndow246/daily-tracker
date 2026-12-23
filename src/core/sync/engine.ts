/**
 * Sync engine: one `syncOnce()` pass reconciles the local Dexie tables with a SyncAdapter.
 *
 * Why this module writes to Dexie directly instead of going through `repo.ts`:
 * `repo` marks every write `dirty = 1` and calls `syncBus.notify()`. Rows that arrive from the
 * server, or that we have just confirmed as pushed, must NOT be marked dirty, and notifying the bus
 * from here would schedule another sync that pulls the same rows again, forever. So pulled rows and
 * "clear dirty" updates go straight to the tables, inside transactions so they cannot interleave
 * with a user's own write.
 *
 * Order per pass: pull + merge (last-write-wins), then push what is still dirty. Merging first means
 * a local edit that lost to a newer remote one is never pushed over it; the server also refuses an
 * older `updatedAt`, which covers the race between our pull and our push.
 */
import { db, tableOf } from '../db'
import { editedAt } from '../editedAt'
import { rowSchemas } from '../schema'
import { getSettings, setSettings } from '../settings'
import { TABLE_NAMES, type DailyTable, type RowOf, type TableName } from '../types'
import { isMissingTable, type PullResult, type SyncAdapter } from './types'
import { isPlausibleCursor } from './paging'
import { fromWire } from './wire'

const PUSH_CHUNK = 200
const DAILY_TABLES: readonly DailyTable[] = [
  'moodLogs',
  'sleepLogs',
  'waterLogs',
  'journal',
  'periodLogs',
  'stepLogs',
]
const USER_KEY = 'sync.userId'
const SERVER_KEY = 'sync.server'
/**
 * Pull cursor per table. Tables are pulled one after another, so one shared cursor could jump past a
 * row another device wrote to an earlier table while later tables were still being pulled. Ignored
 * (and rebuilt) whenever `lastPulledAt` is 0, which is how sign-in, wipe and import reset sync.
 */
// v2: earlier versions could skip the first rows of a table that was new to them, so everything is read once more.
const CURSORS_KEY = 'sync.cursors.v2'
/**
 * Pull this far behind the cursor. Server cursors are wall-clock stamps taken inside a transaction, so
 * two transactions can commit out of order; re-reading a short window makes that harmless (merging is
 * idempotent).
 */
const CURSOR_OVERLAP_MS = 10_000
/** A remote row stamped further ahead than this is a broken clock (or an attack): it would win every merge. */
const MAX_FUTURE_UPDATE_MS = 24 * 60 * 60 * 1000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface SyncOutcome {
  /** False when nobody is signed in: nothing was synced. */
  signedIn: boolean
  pushed: number
  pulled: number
  /** Rows that failed validation (remote rows dropped, local rows held back from the push). */
  invalid: number
  /** Rows the server refused even on their own: left queued, skipped for the rest of the pass. */
  rejected: number
  /** Tables the server does not have yet. Their rows stay queued here; everything else syncs. */
  missing: TableName[]
}

const isDaily = (t: TableName): t is DailyTable => (DAILY_TABLES as readonly string[]).includes(t)

export async function syncOnce(adapter: SyncAdapter): Promise<SyncOutcome> {
  const user = await adapter.getUser()
  if (!user) return { signedIn: false, pushed: 0, pulled: 0, invalid: 0, rejected: 0, missing: [] }

  await adoptUser(user.id)
  await dropForeignRows(user.id)
  for (const table of TABLE_NAMES) await claimRows(table, user.id)
  await adoptServer(adapter.server)

  const since = (await getSettings()).lastPulledAt
  const stored =
    since === 0
      ? {}
      : (((await db.meta.get(CURSORS_KEY))?.value as Record<string, number> | undefined) ?? {})
  const cursors: Record<string, number> = { ...stored }
  let moved = false
  let pulled = 0
  let invalid = 0
  const missing: TableName[] = []

  for (const table of TABLE_NAMES) {
    const from = stored[table] ?? 0
    let res: PullResult
    try {
      res = await adapter.pull(table, Math.max(0, from - CURSOR_OVERLAP_MS))
    } catch (e) {
      if (!isMissingTable(e)) throw e
      // No cursor is kept for it, so it is read from its start once the server has it.
      missing.push(table)
      continue
    }
    // Every table gets its own entry, so none falls back to the shared cursor once it has moved.
    const next = isPlausibleCursor(res.cursor) ? Math.max(from, res.cursor) : from
    if (cursors[table] !== next) {
      cursors[table] = next
      moved = true
    }
    const valid: RowOf<TableName>[] = []
    for (const raw of res.rows) {
      const row = parseRemote(table, raw)
      if (row) valid.push(row)
      else invalid++
    }
    pulled += await mergeRemote(table, valid)
    if (isDaily(table)) await dedupeDailyRows(table)
  }

  let pushed = 0
  let rejected = 0
  for (const table of TABLE_NAMES) {
    if (missing.includes(table)) continue
    const res = await pushDirty(adapter, table, user.id)
    pushed += res.pushed
    invalid += res.invalid
    rejected += res.rejected
  }

  // Only now, with every table pulled, is it safe to move the cursor.
  if (moved) {
    await db.meta.put({ key: CURSORS_KEY, value: cursors })
    const latest = Math.max(since, ...Object.values(cursors))
    if (latest !== since) await setSettings({ lastPulledAt: latest })
  }
  return { signedIn: true, pushed, pulled, invalid, rejected, missing }
}

/** A different account on this device must not inherit the previous account's pull cursor. */
async function adoptUser(userId: string): Promise<void> {
  const stored = await db.meta.get(USER_KEY)
  if (stored?.value === userId) return
  await db.meta.put({ key: USER_KEY, value: userId })
  if (stored !== undefined) await setSettings({ lastPulledAt: 0 })
}

/**
 * A row marked clean is known only to the server that confirmed it. When the app now talks to another
 * one (or this database is from before that was remembered), everything here is offered again, once,
 * and that server is read from its start. The pull comes first, so a row it already has at the same
 * or a newer version is clean again before the push, and only what it lacks is sent.
 */
async function adoptServer(server: string | undefined): Promise<void> {
  if (server === undefined) return
  const stored = await db.meta.get(SERVER_KEY)
  if (stored?.value === server) return
  await setSettings({ lastPulledAt: 0 })
  for (const table of TABLE_NAMES) {
    await tableOf(table)
      .toCollection()
      .modify({ dirty: 1 } as never)
  }
  // Last, so a run that breaks off before this starts over.
  await db.meta.put({ key: SERVER_KEY, value: server })
}

/**
 * Rows that belong to a DIFFERENT account must never be merged into this one or uploaded under it.
 * They are removed (and the pull cursor restarts) so only the signed-in user's data is on the device.
 * Rows with no owner are still claimed below.
 */
async function dropForeignRows(userId: string): Promise<void> {
  let dropped = 0
  for (const table of TABLE_NAMES) {
    dropped += await tableOf(table)
      .filter((r) => r.userId !== null && r.userId !== userId)
      .delete()
  }
  if (dropped > 0) await setSettings({ lastPulledAt: 0 })
}

/** Rows made before sign-in (userId null) now belong to this user and are queued for upload. */
async function claimRows(table: TableName, userId: string): Promise<void> {
  await tableOf(table)
    .filter((r) => r.userId === null)
    // Dexie's modify() takes a loose key/value spec; the shape is fixed right here.
    .modify({ userId, dirty: 1 } as never)
}

function parseRemote(table: TableName, raw: unknown): RowOf<TableName> | null {
  const wire = fromWire(raw)
  const parsed = wire ? rowSchemas[table].safeParse({ ...wire, dirty: 0 }) : null
  if (parsed?.success && parsed.data.updatedAt <= Date.now() + MAX_FUTURE_UPDATE_MS) {
    return parsed.data as RowOf<TableName>
  }
  const id = wire?.id
  console.warn(`[sync] dropped invalid ${table} row`, typeof id === 'string' ? id : '(no id)')
  return null
}

/** Last-write-wins on updatedAt; a tie goes to the remote copy. Returns how many rows changed. */
async function mergeRemote(table: TableName, remote: RowOf<TableName>[]): Promise<number> {
  if (remote.length === 0) return 0
  const t = tableOf(table)
  return db.transaction('rw', t, async () => {
    const locals = await t.bulkGet(remote.map((r) => r.id))
    const winners = remote.filter((r, i) => {
      const local = locals[i]
      return !local || r.updatedAt >= local.updatedAt
    })
    // Sound: winners are RowOf<TableName> values for this very table.
    await t.bulkPut(winners as never[])
    return winners.length
  })
}

/** True for a row a sensor or another app wrote, rather than the person. */
const isAutomatic = (row: object): boolean =>
  'source' in row && (row.source === 'health-connect' || row.source === 'phone-sensor')

const LONGEST_ENTRY = 200_000

/** Different texts for one day, the earlier first, each said once. */
function joinedBodies(rows: readonly { createdAt: number; body: string }[]): string {
  return [...rows]
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => r.body.trim())
    .filter(Boolean)
    .reduce((all, one) => {
      if (all.includes(one)) return all
      return one.includes(all) ? one : `${all}\n\n${one}`
    }, '')
    .slice(0, LONGEST_ENTRY)
}

/**
 * Two devices can each create the single row for a day before they have met. Keep one live row and
 * soft-delete the rest (and queue those deletions): what the person typed beats what a sensor wrote,
 * then the newest wins. Writing is never thrown away: journal texts are joined. Returns how many
 * rows were retired.
 */
export async function dedupeDailyRows(table: DailyTable): Promise<number> {
  const t = tableOf(table)
  return db.transaction('rw', t, async () => {
    const live = await t.filter((r) => r.deletedAt === null).toArray()
    const byDate = new Map<string, typeof live>()
    for (const r of live) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r])
    const now = Date.now()
    let retired = 0
    for (const group of byDate.values()) {
      if (group.length < 2) continue
      const [kept, ...losers] = [...group].sort(
        (a, b) =>
          Number(isAutomatic(a)) - Number(isAutomatic(b)) ||
          b.updatedAt - a.updatedAt ||
          (a.id < b.id ? 1 : -1),
      )
      if (table === 'journal' && kept && 'body' in kept) {
        const body = joinedBodies(group as RowOf<'journal'>[])
        if (body !== kept.body.trim())
          await t.update(kept.id, { body, updatedAt: editedAt(kept), dirty: 1 } as never)
      }
      for (const row of losers) {
        await t.update(row.id, { deletedAt: now, updatedAt: editedAt(row), dirty: 1 } as never)
        retired++
      }
    }
    return retired
  })
}

async function pushDirty(
  adapter: SyncAdapter,
  table: TableName,
  userId: string,
): Promise<{ pushed: number; invalid: number; rejected: number }> {
  const t = tableOf(table)
  // Only this account's rows; another account's stay queued locally until that account signs in.
  const dirty = (await t.where('dirty').equals(1).toArray()).filter((r) => r.userId === userId)
  const sendable: RowOf<TableName>[] = []
  let invalid = 0
  for (const row of dirty) {
    // A non-uuid id would be refused by Postgres on every attempt and block everything behind it.
    if (UUID.test(row.id) && rowSchemas[table].safeParse(row).success) sendable.push(row)
    else {
      invalid++
      console.warn(`[sync] holding back invalid ${table} row`, row.id)
    }
  }

  let pushed = 0
  let rejected = 0
  for (let i = 0; i < sendable.length; i += PUSH_CHUNK) {
    const chunk = sendable.slice(i, i + PUSH_CHUNK)
    try {
      await adapter.push(table, chunk)
      await markClean(table, chunk)
      pushed += chunk.length
    } catch (e) {
      if (!isRowRejection(e)) throw e
      // One bad row fails its whole batch. Retry one by one so it cannot block the rest.
      for (const row of chunk) {
        try {
          await adapter.push(table, [row])
          await markClean(table, [row])
          pushed++
        } catch (e2) {
          if (!isRowRejection(e2)) throw e2
          rejected++
          console.warn(`[sync] server refused ${table} row; skipping it this pass`, row.id)
        }
      }
    }
  }
  return { pushed, invalid, rejected }
}

/**
 * True when the server answered and said no to the data (a Postgres/PostgREST error code), as opposed
 * to a dropped connection or an expired session, which must surface so the pass retries with backoff.
 */
function isRowRejection(e: unknown): boolean {
  if (typeof e !== 'object' || e === null || !('code' in e)) return false
  const code = e.code
  return typeof code === 'string' && code !== '' && !code.startsWith('PGRST3')
}

/** Clear `dirty` only on rows untouched since we read them: an edit made mid-push stays queued. */
async function markClean(table: TableName, sent: RowOf<TableName>[]): Promise<void> {
  const t = tableOf(table)
  await db.transaction('rw', t, async () => {
    for (const row of sent) {
      const now = await t.get(row.id)
      if (now && now.dirty === 1 && now.updatedAt === row.updatedAt) {
        await t.update(row.id, { dirty: 0 } as never)
      }
    }
  })
}
