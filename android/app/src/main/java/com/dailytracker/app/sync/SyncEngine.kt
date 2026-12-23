package com.dailytracker.app.sync

import com.dailytracker.app.core.Edit
import com.dailytracker.app.core.Row
import com.dailytracker.app.core.Store
import com.dailytracker.app.core.TABLES
import com.dailytracker.app.core.Table
import com.dailytracker.app.core.clean
import com.dailytracker.app.core.dirty
import com.dailytracker.app.core.id
import com.dailytracker.app.core.json
import com.dailytracker.app.core.long
import com.dailytracker.app.core.problemWith
import com.dailytracker.app.core.str
import com.dailytracker.app.core.updatedAt
import com.dailytracker.app.core.with
import kotlinx.serialization.json.JsonObject

/** The server refused the data itself (a Postgres error code), rather than the request failing. */
class RowRejected(val code: String, message: String) : Exception(message)

/** The server has not been given this table yet. */
class TableMissing(val table: String) : java.io.IOException("The server has no table for $table yet.")

class Page(val rows: List<JsonObject>, val cursor: Long)

interface Remote {
    /** Signed-in user's id, or null. */
    suspend fun userId(): String?
    /** Rows with synced_at at or after `since`. */
    suspend fun pull(table: Table, since: Long): Page
    /** Throws [RowRejected] when the server says no to the data. */
    suspend fun push(table: Table, rows: List<JsonObject>)
}

class SyncResult(val signedIn: Boolean, val pushed: Int = 0, val pulled: Int = 0, val invalid: Int = 0, val rejected: Int = 0, val missing: List<String> = emptyList())

/**
 * One pass: pull and merge (last write wins), then push what is still dirty. A port of
 * src/core/sync/engine.ts, so phone and web agree on every rule.
 *
 * `version` is the app's own: a new one may understand entries the last one had to leave out, so
 * everything is read once more after an update.
 */
class SyncEngine(private val store: Store, private val remote: Remote, private val version: Int = 0, private val clock: () -> Long = System::currentTimeMillis) {

    /** `first`: tables wanted soonest, for whoever cannot wait for all of them. */
    suspend fun syncOnce(first: List<String> = emptyList()): SyncResult {
        val user = remote.userId() ?: return SyncResult(signedIn = false)
        val cursors = store.edit { adopt(user); cursors() }
        var pulled = 0
        var invalid = 0
        // Tables the server has not been given yet: their rows wait here and the rest still syncs.
        val missing = ArrayList<String>()
        val next = HashMap(cursors)

        for (t in TABLES.sortedBy { t -> first.indexOf(t.name).let { if (it < 0) first.size else it } }) {
            val from = cursors[t.name] ?: 0
            // Server stamps can commit slightly out of order, so re-read a short window. Merging is harmless.
            val page = try { remote.pull(t, maxOf(0, from - OVERLAP_MS)) } catch (_: TableMissing) { missing += t.name; continue }
            if (page.cursor <= clock() + MAX_CURSOR_AHEAD_MS) next[t.name] = maxOf(from, page.cursor)
            val rows = page.rows.mapNotNull { raw ->
                val row = t.fromWire(raw)
                // A row stamped far in the future is a broken clock, and it would win every merge.
                t.clean(row, row.str("userId"), dirty = false)?.takeIf { it.updatedAt <= clock() + MAX_FUTURE_MS }
            }
            invalid += page.rows.size - rows.size
            pulled += store.edit { merge(t, rows) }
        }

        var pushed = 0
        var rejected = 0
        for (t in TABLES) {
            if (t.name in missing) continue
            val queued = store.open().all(t.name).values.filter { it.dirty && it.str("userId") == user }
            val good = queued.filter { t.problemWith(it) == null }
            invalid += queued.size - good.size
            for (chunk in good.chunked(PUSH_CHUNK)) {
                val sent = try {
                    remote.push(t, chunk.map(t::toWire))
                    chunk
                } catch (_: RowRejected) {
                    // One bad row fails its whole batch: retry one by one so it cannot block the rest.
                    chunk.filter { row ->
                        try { remote.push(t, listOf(t.toWire(row))); true } catch (_: RowRejected) { false }
                    }
                }
                store.edit { sent.forEach { markClean(t, it) } }
                pushed += sent.size
                rejected += chunk.size - sent.size
            }
        }
        // Only now, with every table pulled, is it safe to move the cursors.
        if (next != cursors) store.edit { setMeta(CURSORS, json(JsonObject(next.mapValues { json(it.value) }))) }
        return SyncResult(true, pushed, pulled, invalid, rejected, missing)
    }

    private fun Edit.cursors(): Map<String, Long> =
        (meta(CURSORS) as? JsonObject)?.let { o -> o.keys.associateWith { o.long(it) ?: 0 } }.orEmpty()

    /**
     * Rows made before sign-in become this user's and are queued. Rows of a DIFFERENT account are
     * removed, never merged or uploaded, and pulling starts over.
     */
    private fun Edit.adopt(user: String) {
        var restart = meta(USER) != json(user)
        for (t in TABLES) for (row in all(t.name).values.toList()) when (row.str("userId")) {
            user -> Unit
            null -> put(t.name, row.with("userId" to user, "dirty" to 1))
            else -> { erase(t.name, row.id); restart = true }
        }
        if (restart || meta(VERSION) != json(version)) {
            setMeta(USER, json(user))
            setMeta(VERSION, json(version))
            setMeta(CURSORS, JsonObject(emptyMap()))
        }
    }

    /** Newest edit wins; a tie goes to the server's copy. Rows read again unchanged are left alone, so nothing redraws for them. */
    private fun Edit.merge(t: Table, rows: List<Row>): Int {
        val winners = rows.filter { r -> get(t.name, r.id).let { it == null || r.updatedAt >= it.updatedAt && r != it } }
        winners.forEach { put(t.name, it) }
        if (t.daily && winners.isNotEmpty()) dedupeDaily(t.name)
        return winners.size
    }

    /** An edit made while the push was running stays queued. */
    private fun Edit.markClean(t: Table, sent: Row) {
        val now = get(t.name, sent.id) ?: return
        if (now.dirty && now.updatedAt == sent.updatedAt) put(t.name, now.with("dirty" to 0))
    }

    private companion object {
        const val USER = "sync.userId"
        const val VERSION = "sync.version"
        const val CURSORS = "sync.cursors"
        const val PUSH_CHUNK = 200
        const val OVERLAP_MS = 10_000L
        const val MAX_CURSOR_AHEAD_MS = 5 * 60_000L
        const val MAX_FUTURE_MS = 24 * 3_600_000L
    }
}
