package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow

/** A habit with its logs, ready for the rules in src/features/habits (rest, logic, count, due). */
class Habit(val row: Row, logs: List<Row>, private val pauses: List<Row>) {
    val id = row.id
    val name = row.str("name").orEmpty()
    val color = row.str("color") ?: "teal"
    val target: Int? = row.int("target")?.takeIf { it >= 2 }
    val unit: String? = row.str("unit")
    val archived = row.bool("archived") == true
    private val created = dateKeyOf(row.long("createdAt") ?: 0)
    /** Times a week for a weekly habit, null for a daily one. */
    val perWeek: Int? = (row["schedule"] as? JsonObject)?.takeIf { it.str("kind") == "weekly" }?.int("timesPerWeek")
    private val restDays =
        if (perWeek != null) emptySet()
        else (row["restDays"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.intOrNull }.toSet()
    private val done = logs.filter { it.bool("done") == true }.mapNotNull { it.str("date") }.toSortedSet()
    private val skipped = logs.filter { it.bool("skipped") == true }.mapNotNull { it.str("date") }.toSet() - done
    private val counts = logs.groupBy { it.str("date") }.mapValues { (_, l) ->
        l.maxOf { it.int("count") ?: if (it.bool("done") == true) target ?: 0 else 0 }
    }

    fun doneOn(date: DateKey) = date in done
    fun countOn(date: DateKey) = counts[date] ?: 0

    /** Resting that day (planned weekday or a one-off): shown quietly and left out of the day's count. */
    fun restsOn(date: DateKey) = !doneOn(date) && (date in skipped || date.weekday() in restDays)

    /** Neither done nor missed. Doing it anyway always counts. */
    private fun neutral(date: DateKey) = !doneOn(date) && (restsOn(date) || pausedOn(pauses, date))

    /** The week's target, scaled down to its active days; 0 means nothing is expected. */
    private fun weekTarget(week: DateKey): Int {
        val active = (0..6).count { !neutral(week.plusDays(it)) }
        if (active == 0) return 0
        return minOf(active, ceil((perWeek ?: 1) * active / 7.0).toInt())
    }

    private fun doneInWeek(week: DateKey) = done.subSet(week, week.plusDays(7)).size

    fun dueOn(date: DateKey, weekStartsOn: Int): Boolean = when {
        archived -> false
        doneOn(date) -> true
        date < created || neutral(date) -> false
        perWeek == null -> true
        else -> date.weekStart(weekStartsOn).let { doneInWeek(it) < weekTarget(it) }
    }

    /** Days (or weeks, for a weekly habit) in a row ending now. An unfinished today does not break it. */
    fun streak(today: DateKey, weekStartsOn: Int): Int {
        val first = done.firstOrNull() ?: return 0
        var n = 0
        if (perWeek == null) {
            var day = if (doneOn(today)) today else today.plusDays(-1)
            while (day >= first) {
                if (doneOn(day)) n++ else if (!neutral(day)) break
                day = day.plusDays(-1)
            }
            return n
        }
        fun met(w: DateKey) = weekTarget(w).let { it > 0 && doneInWeek(w) >= it }
        val firstWeek = first.weekStart(weekStartsOn)
        var week = today.weekStart(weekStartsOn)
        if (!met(week)) week = week.plusDays(-7)
        while (week >= firstWeek) {
            if (met(week)) n++ else if (weekTarget(week) != 0) break
            week = week.plusDays(-7)
        }
        return n
    }
}

fun pausedOn(pauses: List<Row>, date: DateKey): Boolean =
    pauses.any { p -> date >= p.str("from").orEmpty() && p.str("until").let { it == null || date <= it } }

/** What one tap adds to a counted habit: a round number, about a twentieth of the target. */
fun stepFor(target: Int): Int {
    val raw = maxOf(1, target / 20)
    val pow = 10.0.pow(floor(log10(raw.toDouble()))).toInt()
    return listOf(5, 2, 1).map { it * pow }.first { it <= raw }
}

fun habitsOf(s: Snapshot): List<Habit> {
    val logs = s.live("habitLogs").groupBy { it.str("habitId") }
    val pauses = s.live("pauses")
    return s.live("habits").sortedBy { it.num("order") ?: 0.0 }.map { Habit(it, logs[it.id].orEmpty(), pauses) }
}

/** Tap: a plain habit flips; a counted one goes up a step (`back`: down a step). */
fun Edit.tapHabit(habit: Habit, date: DateKey, back: Boolean = false) {
    val logs = live("habitLogs").filter { it.str("habitId") == habit.id && it.str("date") == date }
    val target = habit.target
    val fields: Array<Pair<String, Any?>> = if (target == null) {
        arrayOf("done" to logs.none { it.bool("done") == true })
    } else {
        val now = logs.maxOfOrNull { it.int("count") ?: if (it.bool("done") == true) target else 0 } ?: 0
        val next = (now + if (back) -stepFor(target) else stepFor(target)).coerceIn(0, 1_000_000)
        arrayOf("count" to next, "done" to (next >= target))
    }
    // Doing it ends a rest day; one log per habit and day.
    val patch = if (fields.any { it == ("done" to true) }) fields + ("skipped" to false) else fields
    if (logs.isEmpty()) create("habitLogs", "habitId" to habit.id, "date" to date, *patch)
    else logs.forEach { update("habitLogs", it.id, *patch) }
}
