package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*

private const val MAX_COUNT = 1_000_000

/** What the habit form holds. `perWeek` is null for a daily habit, `target` for a plain tick. */
class HabitInput(
    val name: String, val icon: String, val color: String, val perWeek: Int?, val restDays: List<Int>,
    val target: Int?, val unit: String,
)

fun parseTarget(raw: String): Int? = raw.replace(Regex("[,\\s]"), "").toIntOrNull()?.takeIf { it in 2..100_000 }

private val HINTS = listOf(
    "read|book|study" to "BookOpen", "run|walk|step|jog" to "Footprints", "gym|lift|workout|exercise|train|push-?up|squat|plank" to "Dumbbell",
    "water|drink|hydrat" to "Droplets", "sleep|bed" to "Bed", "meditat|breath|calm" to "Wind", "bike|cycl" to "Bike",
    "journal|write|diary" to "Pencil", "vitamin|pill|medic" to "Pill", "music|guitar|piano|sing" to "Music",
    "code|program" to "Code", "coffee|tea" to "Coffee", "fruit|veg|apple|eat" to "Apple",
    "language|spanish|french|hindi|german" to "Languages", "stretch|yoga" to "Heart",
).map { (words, icon) -> Regex(words) to icon }

fun suggestIcon(name: String): String? = name.lowercase().let { n -> HINTS.firstOrNull { it.first.containsMatchIn(n) }?.second }

fun nextOrder(rows: List<Row>): Double = (rows.maxOfOrNull { it.num("order") ?: 0.0 } ?: -1.0) + 1

/** Adds a habit, or changes one. A new target re-decides today only; earlier days keep what they were. */
fun Edit.saveHabit(id: String?, input: HabitInput, today: DateKey): String {
    val fields = arrayOf(
        "name" to input.name.trim(), "icon" to input.icon, "color" to input.color,
        "schedule" to if (input.perWeek == null) rowOf("kind" to "daily") else rowOf("kind" to "weekly", "timesPerWeek" to input.perWeek),
        "restDays" to if (input.perWeek == null) input.restDays.sorted() else emptyList<Int>(),
        "target" to (input.target ?: Unset), "unit" to if (input.target == null) Unset else noteOf(input.unit),
    )
    if (id == null) {
        return create("habits", *fields, "archived" to false, "order" to nextOrder(live("habits"))).id
    }
    val before = get("habits", id)?.int("target")
    update("habits", id, *fields)
    if (input.target != null && input.target != before) {
        logsOn(id, today).forEach { l -> l.int("count")?.let { update("habitLogs", l.id, "done" to (it >= input.target)) } }
    }
    return id
}

internal fun Edit.logsOn(habitId: String, date: DateKey) =
    live("habitLogs").filter { it.str("habitId") == habitId && it.str("date") == date }

/** One log per habit and day; doubles from another device are kept in step. */
internal fun Edit.logHabit(habitId: String, date: DateKey, vararg fields: Pair<String, Any?>) {
    val logs = logsOn(habitId, date)
    if (logs.isEmpty()) create("habitLogs", "habitId" to habitId, "date" to date, *fields)
    else logs.forEach { update("habitLogs", it.id, *fields) }
}

fun Edit.setHabitCount(habit: Habit, date: DateKey, count: Int) {
    val target = habit.target ?: return
    val n = count.coerceIn(0, MAX_COUNT)
    // Finishing the day ends a rest day.
    if (n >= target) logHabit(habit.id, date, "count" to n, "done" to true, "skipped" to false)
    else logHabit(habit.id, date, "count" to n, "done" to false)
}

/** A one-off rest day: neither done nor missed. */
fun Edit.setRest(habit: Habit, date: DateKey, resting: Boolean) {
    if (resting) logHabit(habit.id, date, "done" to false, "skipped" to true, "count" to 0)
    else if (logsOn(habit.id, date).isNotEmpty()) logHabit(habit.id, date, "done" to false, "skipped" to false)
}

/** Moves one entry of an ordered list up (-1) or down (+1). */
fun Edit.move(table: String, ids: List<String>, index: Int, by: Int) {
    if (index + by !in ids.indices) return
    val next = ids.toMutableList().apply { add(index + by, removeAt(index)) }
    next.forEachIndexed { i, id -> if (get(table, id)?.num("order") != i.toDouble()) update(table, id, "order" to i) }
}

/** Today becomes a normal day again. A pause that began today has nothing left to keep. */
fun Edit.resumePause(pause: Row, today: DateKey) {
    if (pause.str("from").orEmpty() >= today) remove("pauses", pause.id)
    else update("pauses", pause.id, "until" to today.plusDays(-1))
}
/** The icon names a habit can have. Mirrors src/features/habits/icons.ts. */
val ICON_NAMES = setOf(
    "BookOpen", "Dumbbell", "Droplets", "Moon", "Sun", "Apple", "Brain", "Heart",
    "Footprints", "Bike", "Coffee", "Pencil", "Music", "Leaf", "Languages", "Code",
    "Smile", "Wind", "Flame", "Utensils", "Bed", "Sparkles", "Target", "Pill",
)

/** The chosen icon, or for a habit without one, whatever fits its name. */
fun iconFor(icon: String, name: String): String = if (icon in ICON_NAMES) icon else suggestIcon(name) ?: "Target"
