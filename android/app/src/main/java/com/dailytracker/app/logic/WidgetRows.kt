package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.LocalTime

// What the home screen widgets say, and what a tap on one writes.

/** Every section "Your day" can show, under the names earlier versions saved them. */
val WIDGET_SECTIONS = listOf(
    "habits" to "Habits", "tasks" to "Tasks due today", "water" to "Water", "spent" to "Spent today",
    "meds" to "Medicines due today", "steps" to "Steps today", "focus" to "Focus minutes today",
)

/**
 * `side` is the value at the end of the line and `share` how far along it is. A habit (`of`) or a `task`
 * can be ticked, `water` has a + button, and the rest open `screen`.
 */
data class WidgetRow(
    val text: String, val side: String = "", val of: DayHabit? = null, val task: String? = null, val water: Boolean = false,
    val icon: String = "", val screen: String = "Today", val share: Float? = null,
) {
    val habit: String? get() = of?.habit?.id
    val done: Boolean get() = of?.done == true

    /** The same in a narrow widget, where the name needs the room more than the value does. */
    fun brief(): WidgetRow {
        if (water) return copy(text = side, side = "")
        val short = if (side.endsWith(" more")) "" else side.substringBefore(" of ")
        return copy(text = text.removeSuffix(" today"), side = short)
    }

    /** How a habit stood when this was drawn; `tapSeen` wants it back. */
    val seen: Int get() = of?.let { if (it.habit.target != null) it.count else if (it.done) 1 else 0 } ?: 0
}

/** The saved sections in their order. A widget nobody has set up shows the first few. */
fun widgetSections(saved: String?): List<String> =
    saved.orEmpty().split(',').map { it.trim() }.filter { k -> WIDGET_SECTIONS.any { it.first == k } }.distinct().ifEmpty { listOf("habits", "water", "spent") }

private fun lineOf(h: DayHabit) = WidgetRow(h.habit.name, h.habit.target?.let { "${h.count}/$it" }.orEmpty(), h, icon = "habits", screen = "Habits")

/** All of today's habits in their usual order, so a tick moves nothing. Only when they do not fit do those still to do come first. */
fun habitRows(day: Day, room: Int): List<WidgetRow> {
    val due = day.habits.filter { !it.resting }
    if (due.isEmpty()) return listOf(WidgetRow(if (day.paused) "Paused today" else if (day.allHabits.isEmpty()) "No habits yet" else "No habits due today", icon = if (day.allHabits.isEmpty()) "habits" else "done", screen = "Habits"))
    return (if (due.size <= room) due else due.sortedBy { it.done }.take(room)).map(::lineOf)
}

/** One list of rows per section: for habits, tasks and medicines, what is still to do. */
fun widgetRows(s: Snapshot, day: Day, sections: List<String>, today: DateKey): List<List<WidgetRow>> = sections.map { section ->
    when (section) {
        "habits" -> day.habits.filter { !it.done && !it.resting }.map(::lineOf)
            .ifEmpty { listOf(WidgetRow(if (day.habitsDue > 0) "All habits done" else "No habits due today", icon = "done", screen = "Habits")) }
        "tasks" -> day.tasks.filter { it.long("doneAt") == null }.map { WidgetRow(it.str("title").orEmpty(), task = it.id, icon = "tasks", screen = "Tasks") }
            .ifEmpty { listOf(WidgetRow(if (day.tasks.isEmpty()) "No tasks due today" else "All tasks done", icon = "done", screen = "Tasks")) }
        "water" -> listOf(WidgetRow("Water", "${day.glasses} of ${day.waterGoal}", water = true, icon = "water", share = part(day.glasses, day.waterGoal)))
        "spent" -> listOf(WidgetRow("Spent today", money(day.spent), icon = "spent", screen = "Money"))
        "steps" -> listOf(WidgetRow("Steps", "${grouped((day.steps ?: 0).toLong())} of ${grouped(day.stepsGoal.toLong())}", icon = "steps", share = part(day.steps ?: 0, day.stepsGoal)))
        "focus" -> listOf(WidgetRow("Focus", fmtMinutes(s.on("focusSessions", today).sumOf { it.int("minutes") ?: 0 }), icon = "focus"))
        else -> {
            val now = LocalTime.now().let { it.hour * 60 + it.minute }
            val doses = dosesFor(s, today, today, now)
            doses.filter { !it.taken }.map { WidgetRow(it.med.str("name").orEmpty(), it.time, icon = "meds", screen = "Medicines") }
                .ifEmpty { listOf(WidgetRow(if (doses.isEmpty()) "No medicines due today" else "All medicines taken", icon = "done", screen = "Medicines")) }
        }
    }
}

private fun part(n: Int, goal: Int): Float = if (goal <= 0) 0f else (n.toFloat() / goal).coerceIn(0f, 1f)

/** What fits in `room` lines: a line for each section first, in order, then more of the long lists. The last line of a list says how many it left out. */
fun fitRows(blocks: List<List<WidgetRow>>, room: Int): List<WidgetRow> {
    val kept = blocks.filter { it.isNotEmpty() }.take(maxOf(0, room))
    var spare = room - kept.size
    return kept.flatMap { rows ->
        val n = 1 + minOf(rows.size - 1, spare)
        spare -= n - 1
        if (n == rows.size) rows else rows.take(n - 1) + rows[n - 1].copy(side = "+${rows.size - n} more")
    }
}

/** One number, and the seven days up to today behind it, each 0..1. */
class Figure(
    val label: String, val value: String, val unit: String, val screen: String,
    val week: List<Float>, val share: Float? = null, /** How high the goal lies among the bars. */ val goal: Float? = null, val note: String = "",
)

fun figure(kind: String, s: Snapshot, day: Day): Figure {
    val days = (6 downTo 0).map { day.date.plusDays(-it) }
    fun draw(goal: Int, of: (DateKey) -> Long): Pair<List<Float>, Float> {
        val each = days.map(of)
        val top = maxOf(each.max(), goal.toLong(), 1L).toFloat()
        return each.map { it / top } to goal / top
    }
    return when (kind) {
        "water" -> draw(day.waterGoal) { d -> (s.on("waterLogs", d).firstOrNull()?.int("glasses") ?: 0).toLong() }.let { (week, goal) ->
            Figure("Water", "${day.glasses}", "of ${plural(day.waterGoal, "glass", "glasses")}", "Today", week, part(day.glasses, day.waterGoal), goal)
        }
        "steps" -> draw(day.stepsGoal) { d -> (s.on("stepLogs", d).firstOrNull()?.int("steps") ?: 0).toLong() }.let { (week, goal) ->
            Figure("Steps", grouped((day.steps ?: 0).toLong()), "of ${grouped(day.stepsGoal.toLong())}", "Today", week, part(day.steps ?: 0, day.stepsGoal), goal)
        }
        else -> {
            val month = s.live("expenses").filter { it.str("date").orEmpty().let { d -> d.take(7) == day.date.take(7) && d <= day.date } }.sumOf { it.amount }
            Figure("Spent", money(day.spent), "today", "Money", draw(0) { d -> s.on("expenses", d).sumOf { it.amount } }.first, note = "${money(Math.round(month / 100.0) * 100)} this month")
        }
    }
}

/** The mood of the seven days up to today, 1..5, null where none was logged. */
fun moodWeek(s: Snapshot, today: DateKey): List<Int?> = (6 downTo 0).map { s.on("moodLogs", today.plusDays(-it)).firstOrNull()?.int("mood") }

/** One line; about a square; or room for a second part beside the first. */
enum class Shape { Low, Small, Wide }

/** For a widget this many dp wide and high. A home screen that does not say gets the square. */
fun shapeFor(width: Int, height: Int): Shape = if (height in 1..109) Shape.Low else if (width >= 250) Shape.Wide else Shape.Small

/**
 * A tap on a habit that looked like `seen` on the widget. If it has changed since, the widget was not
 * redrawn yet and this is the same tap again.
 */
fun Edit.tapSeen(habit: Habit, date: DateKey, seen: Int) {
    val logs = logsOn(habit.id, date)
    val done = logs.any { it.bool("done") == true }
    val now = if (habit.target != null) logs.maxOfOrNull { it.int("count") ?: if (it.bool("done") == true) habit.target else 0 } ?: 0 else if (done) 1 else 0
    if (now == seen && !(habit.target != null && done)) tapHabit(habit, date)
}

/** Ticks a task off; one that already is keeps the time it was done. */
fun Edit.finishTask(id: String, now: Long) {
    if (live("tasks").any { it.id == id && it.long("doneAt") == null }) update("tasks", id, "doneAt" to now)
}
