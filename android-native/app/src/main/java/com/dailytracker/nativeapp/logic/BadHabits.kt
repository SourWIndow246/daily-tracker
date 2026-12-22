package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*

/** How many past days, besides today, can still be logged. */
const val LOG_BACK_DAYS = 7

/** A habit to stop. Each clean day is logged by hand, so an unlogged day is unknown, not a slip. */
class BadHabit(val row: Row, logs: List<Row>) {
    val name = row.str("name").orEmpty()
    private val clean = logs.filter { it.bool("clean") == true }.mapNotNull { it.str("date") }.toSortedSet()

    fun cleanOn(date: DateKey) = date in clean

    /** Clean days in a row. Today may still be open; two open days end it. */
    fun streak(today: DateKey): Int =
        generateSequence(if (cleanOn(today)) today else today.plusDays(-1)) { it.plusDays(-1) }.takeWhile(::cleanOn).count()

    fun best(today: DateKey): Int {
        var best = 0
        var run = 0
        var before: DateKey? = null
        for (d in clean.filter { it <= today }) {
            run = if (before?.plusDays(1) == d) run + 1 else 1
            best = maxOf(best, run)
            before = d
        }
        return best
    }

    fun cleanInLast30(today: DateKey) = (0..29).count { cleanOn(today.plusDays(-it)) }
}

fun badHabitsOf(s: Snapshot): List<BadHabit> {
    val logs = s.live("badHabitLogs").groupBy { it.str("badHabitId") }
    return s.live("badHabits").sortedBy { it.num("order") ?: 0.0 }.map { BadHabit(it, logs[it.id].orEmpty()) }
}

fun Edit.setClean(badHabitId: String, date: DateKey, clean: Boolean) {
    val logs = live("badHabitLogs").filter { it.str("badHabitId") == badHabitId && it.str("date") == date }
    if (logs.isEmpty()) { if (clean) create("badHabitLogs", "badHabitId" to badHabitId, "date" to date, "clean" to true) }
    else logs.forEach { update("badHabitLogs", it.id, "clean" to clean) }
}
