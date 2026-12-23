package com.dailytracker.app.core

import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** What each table is called where people choose one. */
val TABLE_LABELS = mapOf(
    "habits" to "Habits", "habitLogs" to "Habit check-ins", "moodLogs" to "Mood", "sleepLogs" to "Sleep", "naps" to "Naps", "waterLogs" to "Water", "workouts" to "Workouts",
    "stepLogs" to "Steps", "weightLogs" to "Weight", "expenses" to "Expenses", "incomes" to "Income", "budgets" to "Budgets", "recurringExpenses" to "Repeating expenses", "tasks" to "Tasks",
    "focusSessions" to "Focus sessions", "journal" to "Journal", "medications" to "Medicines", "medLogs" to "Medicine doses", "periodLogs" to "Cycle", "badHabits" to "Bad habits",
    "badHabitLogs" to "Bad habit check-ins", "pauses" to "Pauses",
)

/** Reads and writes the web app's own backup file (Me, "Backup and data"), so data moves either way. */
object Backup {
    private const val APP = "daily-tracker"
    private const val VERSION = 1
    const val MAX_BYTES = 20 * 1024 * 1024

    /** These belong to one device and never travel in a file. Same list as the web app. */
    private val DEVICE_ONLY = setOf(
        "lastPulledAt", "reminders", "medicineReminders", "skipIfLogged", "weatherLocation", "appLock", "healthConnect",
    )

    class Parsed(val tables: Map<String, List<JsonObject>>, val settings: JsonObject) {
        val total: Int get() = tables.values.sumOf { it.size }
    }

    class Problem(message: String) : Exception(message)

    /** `kept`: entries skipped because this phone already has a newer copy. */
    class Result(val added: Int, val updated: Int, val kept: Int)

    /** Checks the whole file before anything is written. */
    fun parse(text: String): Parsed {
        val root = runCatching { Json.parseToJsonElement(text) }.getOrNull() as? JsonObject
            ?: throw Problem("That file isn't a backup. Choose the JSON file exported from Daily Tracker.")
        if (root.str("app") != APP) throw Problem("This doesn't look like a Daily Tracker backup.")
        val version = root.int("version") ?: throw Problem("This backup has no version, so it can't be read safely.")
        if (version > VERSION) throw Problem("This backup is from a newer version of the app.")
        val given = root["tables"] as? JsonObject ?: throw Problem("This backup has no data in it.")
        val tables = TABLES.associate { t ->
            val rows = given[t.name] ?: JsonArray(emptyList())
            if (rows !is JsonArray) throw Problem("${t.name} is damaged in this file. Nothing was imported.")
            t.name to rows.mapIndexed { i, e ->
                val bad = (e as? JsonObject)?.let { t.problemWith(it) ?: return@mapIndexed it } ?: "the entry"
                throw Problem("${t.name}, entry ${i + 1}: $bad is not valid. Nothing was imported.")
            }
        }
        val settings = (root["settings"] as? JsonObject).orEmpty().filterKeys { it !in DEVICE_ONLY }
        return Parsed(tables, JsonObject(settings))
    }

    private fun cell(e: JsonElement?): String {
        val text = when (e) { null, JsonNull -> ""; is JsonPrimitive -> e.content; else -> e.toString() }
        // Text that starts like a formula would run when a spreadsheet opens it.
        val safe = if (e is JsonPrimitive && e.isString && text.isNotEmpty() && text[0] in "=+-@\t\r") "'$text" else text
        return if (safe.any { it in "\",\r\n" }) "\"" + safe.replace("\"", "\"\"") + "\"" else safe
    }

    /** One table for a spreadsheet, live rows only, as the web app writes it. */
    fun csv(s: Snapshot, table: String): String {
        val columns = TABLE.getValue(table).columns
        return (listOf(columns.joinToString(",")) + s.live(table).sortedWith(compareBy({ it.str("date").orEmpty() }, { it.long("createdAt") ?: 0 }, { it.id })).map { row -> columns.joinToString(",") { cell(row[it]) } }).joinToString("") { it + "\r\n" }
    }

    /** Merges by id, newest edit wins. Imported rows are queued for sync. */
    suspend fun restore(store: Store, file: Parsed): Result = store.edit {
        var added = 0
        var updated = 0
        var kept = 0
        for (t in TABLES) for (row in file.tables[t.name].orEmpty()) {
            val local = get(t.name, row.id)
            if (local != null && local.updatedAt > row.updatedAt) { kept++; continue }
            if (local == null) added++ else updated++
            put(t.name, checkNotNull(t.clean(row, local?.str("userId"), dirty = true)))
        }
        setSettings(settings.merge(file.settings))
        TABLES.filter { it.daily }.forEach { dedupeDaily(it.name) }
        Result(added, updated, kept)
    }

    fun export(s: Snapshot, now: Long = System.currentTimeMillis()): String {
        val tables = TABLES.associate { t ->
            t.name to JsonArray(s.all(t.name).values.sortedBy { it.id }.map { JsonObject(it - "dirty" - "userId") })
        }
        return rowOf(
            "app" to APP,
            "version" to VERSION,
            "exportedAt" to Instant.ofEpochMilli(now).toString(),
            "settings" to JsonObject(s.settings.raw - DEVICE_ONLY),
            "tables" to JsonObject(tables),
        ).toString()
    }
}
