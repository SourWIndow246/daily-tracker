package com.dailytracker.nativeapp.core

import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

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
