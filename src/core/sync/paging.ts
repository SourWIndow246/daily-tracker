/** Pure helpers for pulling rows page by page; kept apart from the network code so they can be tested. */

/** A server cursor this far ahead of our own clock is garbage (or hostile): following it would hide new rows. */
const MAX_CURSOR_AHEAD_MS = 5 * 60 * 1000

export function isPlausibleCursor(value: unknown, now: number = Date.now()): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value <= now + MAX_CURSOR_AHEAD_MS
}

/**
 * PostgREST `or` filter for "strictly after (syncedAt, id)". Both parts come from rows the server
 * returned, so the id is checked to be a plain uuid before it goes into the filter string.
 */
export function keysetAfter(syncedAt: number, id: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Unexpected row id while paging')
  return `synced_at.gt.${syncedAt},and(synced_at.eq.${syncedAt},id.gt.${id})`
}
