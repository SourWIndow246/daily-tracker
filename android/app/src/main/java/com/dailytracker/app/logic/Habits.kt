package com.dailytracker.app.logic

import com.dailytracker.app.core.*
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
    val icon = row.str("icon").orEmpty()
    val color = row.str("color") ?: "teal"
    val target: Int? = row.int("target")?.takeIf { it >= 2 }
    val unit: String? = row.str("unit")
    val archived = row.bool("archived") == true
    val created: DateKey = dateKeyOf(row.long("createdAt") ?: 0)
    /** Times a week for a weekly habit, null for a daily one. */
    val perWeek: Int? = (row["schedule"] as? JsonObject)?.takeIf { it.str("kind") == "weekly" }?.int("timesPerWeek")
    val restDays: Set<Int> =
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
    fun neutral(date: DateKey) = !doneOn(date) && (restsOn(date) || pausedOn(pauses, date))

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

    /** The longest run ever. Rest and paused days (or weeks) bridge it. */
    fun best(weekStartsOn: Int): Int {
        val step = if (perWeek == null) 1 else 7
        val hits = if (perWeek == null) done.toList() else done.map { it.weekStart(weekStartsOn) }.distinct()
            .filter { w -> weekTarget(w).let { it > 0 && doneInWeek(w) >= it } }
        var best = 0
        var run = 0
        var before: DateKey? = null
        for (d in hits) {
            val bridged = before != null && generateSequence(before.plusDays(step)) { it.plusDays(step) }.takeWhile { it < d }
                .all { if (perWeek == null) neutral(it) else weekTarget(it) == 0 }
            run = if (bridged) run + 1 else 1
            best = maxOf(best, run)
            before = d
        }
        return best
    }

    /**
     * Share (0..1) of what was expected that got done; null when nothing was. Days before the habit,
     * and rest, are left out. A weekly habit is judged by whole weeks: one that is only partly in
     * the range, or still running, counts once its target is met.
     */
    fun rate(from: DateKey, to: DateKey, weekStartsOn: Int): Double? {
        val start = maxOf(from, created)
        if (perWeek == null) {
            val expected = daysFrom(start, to).filter { !neutral(it) }
            return if (expected.isEmpty()) null else expected.count(::doneOn).toDouble() / expected.size
        }
        val weeks = generateSequence(start.weekStart(weekStartsOn)) { it.plusDays(7) }.takeWhile { it <= to }.map { it to weekTarget(it) }
            .filter { (w, target) -> target > 0 && (created <= w && w.plusDays(6) <= to || doneInWeek(w) >= target) }.toList()
        return if (weeks.isEmpty()) null else weeks.sumOf { (w, target) -> minOf(doneInWeek(w), target) }.toDouble() / weeks.sumOf { it.second }
    }

    /** Days done this week, and how many it asks for (0 when the whole week is paused). */
    fun weekProgress(date: DateKey, weekStartsOn: Int): Pair<Int, Int> =
        date.weekStart(weekStartsOn).let { doneInWeek(it) to weekTarget(it) }

    /** Mean count per day over the last 30 days; days with nothing logged count as 0. */
    fun average(today: DateKey): Double {
        val days = daysFrom(maxOf(today.plusDays(-29), created), today).filter { !neutral(it) || countOn(it) > 0 }
        return if (days.isEmpty()) 0.0 else days.sumOf { countOn(it).toDouble() } / days.size
    }

    /** The day with the highest count, the latest one on a tie. */
    fun bestDay(): Pair<DateKey, Int>? =
        counts.entries.filter { it.value > 0 }.maxWithOrNull(compareBy({ it.value }, { it.key }))?.let { it.key.orEmpty() to it.value }
}

private fun daysFrom(from: DateKey, to: DateKey): List<DateKey> = generateSequence(from) { it.plusDays(1) }.takeWhile { it <= to }.toList()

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
    val logs = logsOn(habit.id, date)
    val target = habit.target
    if (target != null) {
        // Read here, not from the screen, so quick taps build on each other.
        val now = logs.maxOfOrNull { it.int("count") ?: if (it.bool("done") == true) target else 0 } ?: 0
        setHabitCount(habit, date, now + if (back) -stepFor(target) else stepFor(target))
    } else if (logs.any { it.bool("done") == true }) logHabit(habit.id, date, "done" to false)
    else logHabit(habit.id, date, "done" to true, "skipped" to false)
}
