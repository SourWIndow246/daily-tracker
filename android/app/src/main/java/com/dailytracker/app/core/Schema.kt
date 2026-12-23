package com.dailytracker.app.core

import java.time.LocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/**
 * What a valid row looks like, per table. Mirrors src/core/schema.ts and the CHECK constraints in
 * supabase/migrations: keep the three in step.
 */
class Field(val optional: Boolean, val ok: (JsonElement) -> Boolean)

/** `daily` tables hold at most one live row per day. */
class Table(val name: String, val pg: String, val daily: Boolean, val fields: Map<String, Field>)

private typealias Check = (JsonElement) -> Boolean

private fun text(e: JsonElement): String? = (e as? JsonPrimitive)?.takeIf { it.isString }?.content
private fun number(e: JsonElement): Double? =
    (e as? JsonPrimitive)?.takeIf { !it.isString && it !is JsonNull }?.doubleOrNull

private fun words(max: Int): Check = { e -> text(e)?.let { it.length <= max } ?: false }
private fun name(max: Int): Check = { e -> text(e)?.let { it.isNotBlank() && it.trim().length <= max } ?: false }
private fun range(min: Double, max: Double): Check = { e -> number(e)?.let { it in min..max } ?: false }
private fun whole(min: Long = Long.MIN_VALUE, max: Long = Long.MAX_VALUE): Check = { e ->
    number(e)?.let { it % 1.0 == 0.0 && it >= min.toDouble() && it <= max.toDouble() } ?: false
}
private fun match(re: Regex): Check = { e -> text(e)?.matches(re) ?: false }
private fun oneOf(vararg v: String): Check = { e -> text(e) in v }
private fun orNull(c: Check): Check = { e -> e is JsonNull || c(e) }
private fun list(max: Int, item: Check): Check = { e -> e is JsonArray && e.size <= max && e.all(item) }

private val uuid = match(Regex("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"))
private val clock = match(Regex("([01]\\d|2[0-3]):[0-5]\\d"))
private val dateShape = Regex("\\d{4}-\\d{2}-\\d{2}")
private val day: Check = { e ->
    text(e)?.let { it.matches(dateShape) && runCatching { LocalDate.parse(it) }.isSuccess } ?: false
}
private val anyNumber = range(-Double.MAX_VALUE, Double.MAX_VALUE)
private val flag: Check = { e -> (e as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull != null }
private val scale5 = whole(1, 5)
private val scale3 = whole(1, 3)
private val note = words(5000)
private val color = oneOf(
    "teal", "amber", "rose", "sky", "lime", "violet", "slate", "orange", "emerald", "cyan", "indigo",
    "fuchsia", "pink", "red", "yellow", "stone",
)
private val schedule: Check = { e ->
    val o = e as? JsonObject
    when (o?.get("kind")?.let(::text)) {
        "daily" -> true
        "weekly" -> o["timesPerWeek"]?.let(whole(1, 7)) ?: false
        else -> false
    }
}
private val weekdays: Check = { e -> list(7, whole(0, 6))(e) && (e as JsonArray).let { it.toSet().size == it.size } }
private val doseTimes: Check = { e ->
    list(6, clock)(e) && (e as JsonArray).let { a -> a.isNotEmpty() && a.mapNotNull(::text).zipWithNext().all { (x, y) -> x < y } }
}

private fun table(
    name: String,
    pg: String,
    vararg required: Pair<String, Check>,
    optional: Map<String, Check> = emptyMap(),
    daily: Boolean = false,
) = Table(name, pg, daily, required.associate { (k, c) -> k to Field(false, c) } + optional.mapValues { Field(true, it.value) })

/** Same order as the web app's TABLE_NAMES. */
val TABLES: List<Table> = listOf(
    table(
        "habits", "habits",
        "name" to name(80), "icon" to name(64), "color" to color, "schedule" to schedule, "archived" to flag, "order" to anyNumber,
        optional = mapOf("target" to whole(2, 100_000), "unit" to name(24), "restDays" to weekdays, "reminderTime" to clock),
    ),
    table(
        "habitLogs", "habit_logs", "habitId" to uuid, "date" to day, "done" to flag,
        optional = mapOf("count" to whole(0, 1_000_000), "skipped" to flag),
    ),
    table(
        "moodLogs", "mood_logs", "date" to day, "mood" to scale5, "energy" to scale5,
        "tags" to list(Int.MAX_VALUE) { text(it) != null },
        optional = mapOf("note" to note), daily = true,
    ),
    table(
        "sleepLogs", "sleep_logs",
        "date" to day, "bedTime" to clock, "wakeTime" to clock, "hours" to range(0.0, 24.0), "quality" to scale5,
        optional = mapOf("source" to oneOf("manual", "health-connect")), daily = true,
    ),
    table("waterLogs", "water_logs", "date" to day, "glasses" to whole(0, 1_000_000), daily = true),
    table(
        "workouts", "workouts", "date" to day, "type" to name(80), "minutes" to whole(1, 1_000_000), "intensity" to scale3,
        optional = mapOf("note" to note),
    ),
    table(
        "expenses", "expenses", "date" to day, "amount" to whole(0), "category" to name(80),
        optional = mapOf("note" to note, "recurringId" to uuid),
    ),
    table("budgets", "budgets", "category" to name(80), "monthlyLimit" to whole(0)),
    table("tasks", "tasks", "title" to name(200), "dueDate" to orNull(day), "priority" to scale3, "doneAt" to orNull(whole())),
    table("journal", "journal", "date" to day, "body" to words(200_000), optional = mapOf("prompt" to words(1000)), daily = true),
    table(
        "weightLogs", "weight_logs", "date" to day, "weightKg" to range(1.0, 1000.0),
        optional = mapOf("time" to clock, "note" to note, "source" to oneOf("manual", "import", "health-connect")),
    ),
    table(
        "periodLogs", "period_logs", "date" to day, "flow" to oneOf("spotting", "light", "medium", "heavy"),
        "symptoms" to list(7, oneOf("cramps", "headache", "bloating", "mood_swings", "tender_breasts", "acne", "tired")),
        optional = mapOf("note" to note), daily = true,
    ),
    table("badHabits", "bad_habits", "name" to name(80), "archived" to flag, "order" to anyNumber, optional = mapOf("note" to note)),
    table("badHabitLogs", "bad_habit_logs", "badHabitId" to uuid, "date" to day, "clean" to flag),
    table("pauses", "pauses", "from" to day, "until" to orNull(day), optional = mapOf("note" to note)),
    table(
        "stepLogs", "step_logs",
        "date" to day, "steps" to whole(0, 200_000), "source" to oneOf("manual", "health-connect", "phone-sensor"),
        optional = mapOf("phoneSensorSteps" to whole(0, 200_000)), daily = true,
    ),
    table(
        "medications", "medications", "name" to name(80), "times" to doseTimes, "archived" to flag, "order" to anyNumber,
        optional = mapOf("dose" to words(40), "note" to note),
    ),
    table("medLogs", "med_logs", "medicationId" to uuid, "date" to day, "slot" to whole(0, 5), "taken" to flag),
    table(
        "focusSessions", "focus_sessions",
        "date" to day, "startedAt" to whole(0), "minutes" to whole(1, 600), "taskId" to orNull(uuid),
        optional = mapOf("label" to words(80)),
    ),
    table(
        "recurringExpenses", "recurring_expenses",
        "amount" to whole(1), "category" to name(80), "dayOfMonth" to whole(1, 31),
        "startMonth" to match(Regex("\\d{4}-(0[1-9]|1[0-2])")), "active" to flag,
        optional = mapOf("note" to note),
    ),
    table("incomes", "incomes", "date" to day, "amount" to whole(1), "source" to name(80), optional = mapOf("note" to note)),
    table("naps", "naps", "date" to day, "minutes" to whole(1, 720)),
)
val TABLE: Map<String, Table> = TABLES.associateBy { it.name }

private val BASE: Map<String, Check> =
    mapOf("id" to uuid, "createdAt" to whole(), "updatedAt" to whole(), "deletedAt" to orNull(whole()))

/** Every column of a table, without its bookkeeping on this phone. */
val Table.columns: List<String> get() = (BASE.keys + fields.keys).toList()

/** The first field that is missing or wrong, or null when the row is fine. */
fun Table.problemWith(row: JsonObject): String? {
    for ((k, ok) in BASE) if (row[k]?.let(ok) != true) return k
    for ((k, f) in fields) {
        val v = row[k]
        if (if (v == null) !f.optional else !f.ok(v)) return k
    }
    return null
}

/** The row with only the keys this app knows, plus its local bookkeeping; null when it is not valid. */
fun Table.clean(row: JsonObject, userId: String?, dirty: Boolean): Row? {
    if (problemWith(row) != null) return null
    val known = row.filterKeys { it in BASE || it in fields }
    return JsonObject(known + mapOf("userId" to json(userId), "dirty" to json(if (dirty) 1 else 0)))
}
