/**
 * The time to put on a changed row: always later than the version it was made on, also when that
 * came from a device whose clock is ahead. Otherwise the edit would lose to what it replaced.
 */
export const editedAt = (row: { updatedAt: number }): number =>
  Math.max(Date.now(), row.updatedAt + 1)
