package com.dailytracker.app.core

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** One row to write; a null `row` removes it for good (only used for another account's rows). */
class Change(val table: String, val id: String, val row: Row?)

interface Persistence {
    /** The file was damaged and an empty one took its place: the next write has to hold everything. */
    val lost: Boolean get() = false

    fun load(): Map<String, List<Row>>
    fun loadMeta(): Map<String, JsonElement>

    /** All or nothing. */
    fun write(changes: List<Change>, meta: Map<String, JsonElement>)
}

const val SETTINGS_KEY = "settings"

/** Everything at one moment. Immutable, so a screen never sees half of an edit. */
class Snapshot(internal val tables: Map<String, Map<String, Row>>, val meta: Map<String, JsonElement>) {
    val settings: Settings = Settings.from(meta[SETTINGS_KEY] as? JsonObject)

    fun all(table: String): Map<String, Row> = tables[table].orEmpty()
    fun live(table: String): List<Row> = all(table).values.filter { it.live }
    fun on(table: String, date: DateKey): List<Row> = all(table).values.filter { it.live && it.str("date") == date }

    /** Whether anything here belongs to an account other than `user`: signing in as `user` would remove it. */
    fun hasOthers(user: String): Boolean = tables.values.any { t -> t.values.any { r -> r.str("userId").let { it != null && it != user } } }

    /** How many changes have not reached the server yet. */
    fun waiting(): Int = tables.values.sumOf { t -> t.values.count { it.dirty } }
}

/** Rows a sensor or another app wrote, rather than the person. */
private val AUTOMATIC = setOf("health-connect", "phone-sensor")
private const val LONGEST_ENTRY = 200_000

/** Different texts for one day, the earlier first, each said once. */
private fun joined(rows: List<Row>): String = rows.sortedBy { it.long("createdAt") ?: 0 }.map { it.str("body").orEmpty().trim() }.filter { it.isNotEmpty() }
    .fold("") { all, one -> if (one in all) all else if (all in one) one else "$all\n\n$one" }.take(LONGEST_ENTRY)

/**
 * The app's data: memory in front of the database. Edits run one at a time, reach the database
 * first and only then show, so what is on screen is always what is saved.
 */
class Store(private val persistence: Persistence, private val clock: () -> Long = System::currentTimeMillis) {
    private val lock = Mutex()
    private val current = MutableStateFlow<Snapshot?>(null)

    /** Null until the first load has finished. */
    val snapshot: StateFlow<Snapshot?> = current

    suspend fun open(): Snapshot = lock.withLock { loaded() }

    private fun loaded(): Snapshot = current.value ?: Snapshot(
        persistence.load().mapValues { (_, rows) -> rows.associateBy { it.id } },
        persistence.loadMeta(),
    ).also { current.value = it }

    /** Runs `block` as one all-or-nothing change. Call it off the main thread. */
    suspend fun <T> edit(block: Edit.() -> T): T = lock.withLock {
        val edit = Edit(loaded(), clock())
        val result = edit.block()
        current.value = edit.commit(persistence)
        result
    }
}

class Edit internal constructor(private val base: Snapshot, val now: Long) {
    private val changed = LinkedHashMap<String, LinkedHashMap<String, Row?>>()
    private val metaChanged = LinkedHashMap<String, JsonElement>()

    fun get(table: String, id: String): Row? {
        val mine = changed[table]
        return if (mine != null && id in mine) mine[id] else base.all(table)[id]
    }

    fun all(table: String): Map<String, Row> {
        val mine = changed[table] ?: return base.all(table)
        val out = LinkedHashMap(base.all(table))
        for ((id, row) in mine) if (row == null) out.remove(id) else out[id] = row
        return out
    }

    fun live(table: String): List<Row> = all(table).values.filter { it.live }

    fun meta(key: String): JsonElement? = metaChanged[key] ?: base.meta[key]
    fun setMeta(key: String, value: JsonElement) { metaChanged[key] = value }
    val settings: Settings get() = Settings.from(meta(SETTINGS_KEY) as? JsonObject)
    fun setSettings(s: Settings) = setMeta(SETTINGS_KEY, s.raw)

    /** Stores a row as it is: for sync and import. Screens use the functions below. */
    fun put(table: String, row: Row) { changed.getOrPut(table) { LinkedHashMap() }[row.id] = row }
    fun erase(table: String, id: String) { changed.getOrPut(table) { LinkedHashMap() }[id] = null }

    private fun save(table: String, row: Row): Row {
        val bad = TABLE.getValue(table).problemWith(row)
        require(bad == null) { "$table: $bad is not valid" }
        put(table, row)
        return row
    }

    fun create(table: String, vararg fields: Pair<String, Any?>): Row = createAs(table, newId(now), *fields)

    /** For a row whose id follows from where it came from, so reading it again cannot make a second one. */
    fun createAs(table: String, id: String, vararg fields: Pair<String, Any?>): Row = save(
        table,
        rowOf(*fields).with(
            "id" to id, "userId" to null, "createdAt" to now, "updatedAt" to now, "deletedAt" to null, "dirty" to 1,
        ),
    )

    fun update(table: String, id: String, vararg fields: Pair<String, Any?>): Row {
        val row = requireNotNull(get(table, id)) { "Row not found: $table/$id" }
        return save(table, row.with(*fields).with("updatedAt" to after(row), "dirty" to 1))
    }

    /** A change is always newer than what it was made on, also when that came from a device whose clock is ahead. */
    private fun after(row: Row): Long = maxOf(now, row.updatedAt + 1)

    /** Soft delete: the row stays so the deletion can sync. */
    fun remove(table: String, id: String) = update(table, id, "deletedAt" to now)
    fun restore(table: String, id: String) = update(table, id, "deletedAt" to null)

    /**
     * The single row for a day: updates the live one (keeping fields left out), else revives a
     * deleted one with none of its old values, else creates it.
     */
    fun upsertForDate(table: String, date: DateKey, vararg fields: Pair<String, Any?>): Row {
        val rows = all(table).values.filter { it.str("date") == date }
        rows.firstOrNull { it.live }?.let { return update(table, it.id, *fields) }
        val old = rows.firstOrNull() ?: return create(table, "date" to date, *fields)
        val kept = JsonObject(old.filterKeys { it == "id" || it == "userId" || it == "createdAt" })
        return save(table, kept.with("date" to date, *fields).with("updatedAt" to after(old), "deletedAt" to null, "dirty" to 1))
    }

    /**
     * Two devices can each create a day's single row before they meet: keep one, retire the rest.
     * What the person typed beats what a sensor wrote, then the newest wins. Writing is never thrown away.
     */
    fun dedupeDaily(table: String) {
        live(table).groupBy { it.str("date") }.values.filter { it.size > 1 }.forEach { rows ->
            val ordered = rows.sortedWith(compareBy<Row> { it.str("source") in AUTOMATIC }.thenByDescending { it.updatedAt }.thenByDescending { it.id })
            if (table == "journal") joined(rows).let { if (it != ordered.first().str("body").orEmpty().trim()) update(table, ordered.first().id, "body" to it) }
            ordered.drop(1).forEach { remove(table, it.id) }
        }
    }

    internal fun commit(to: Persistence): Snapshot {
        if (changed.isEmpty() && metaChanged.isEmpty()) return base
        val next = Snapshot(base.tables + changed.keys.associateWith { all(it) }, base.meta + metaChanged)
        if (to.lost) to.write(next.tables.flatMap { (t, rows) -> rows.values.map { Change(t, it.id, it) } }, next.meta)
        else to.write(changed.flatMap { (t, rows) -> rows.map { (id, row) -> Change(t, id, row) } }, metaChanged)
        return next
    }
}
