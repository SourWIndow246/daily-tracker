package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.LocalTime

// What the big home screen widget says.

/** Every section it can show, under the names earlier versions saved them. */
val WIDGET_SECTIONS = listOf(
    "habits" to "Habits", "water" to "Water", "spent" to "Spent today",
    "meds" to "Medicines due today", "steps" to "Steps today", "focus" to "Focus minutes today",
)

/** `side` is the value at the end of the line. A `habit` can be ticked, `water` has a + button, the rest open `screen`. */
class WidgetRow(val text: String, val side: String = "", val habit: String? = null, val water: Boolean = false, val icon: String = "", val screen: String = "Today")

/** The saved sections in their order. A widget nobody has set up shows the first three. */
fun widgetSections(saved: String?): List<String> =
    saved.orEmpty().split(',').map { it.trim() }.filter { k -> WIDGET_SECTIONS.any { it.first == k } }.distinct().ifEmpty { listOf("habits", "water", "spent") }

/** One list of rows per section: for habits and medicines, what is still to do. */
fun widgetRows(s: Snapshot, day: Day, sections: List<String>, today: DateKey): List<List<WidgetRow>> = sections.map { section ->
    when (section) {
        "habits" -> day.habits.filter { !it.done && !it.resting }
            .map { h -> WidgetRow(h.habit.name, h.habit.target?.let { "${h.count}/$it" }.orEmpty(), h.habit.id, icon = "habits", screen = "Habits") }
            .ifEmpty { listOf(WidgetRow(if (day.habitsDue > 0) "All habits done" else "No habits due today", icon = "done", screen = "Habits")) }
        "water" -> listOf(WidgetRow("Water", "${day.glasses} of ${day.waterGoal}", water = true, icon = "water"))
        "spent" -> listOf(WidgetRow("Spent today", money(day.spent), icon = "spent", screen = "Money"))
        "steps" -> listOf(WidgetRow("Steps", "${grouped((day.steps ?: 0).toLong())} of ${grouped(day.stepsGoal.toLong())}", icon = "steps"))
        "focus" -> listOf(WidgetRow("Focus", fmtMinutes(s.on("focusSessions", today).sumOf { it.int("minutes") ?: 0 }), icon = "focus"))
        else -> {
            val now = LocalTime.now().let { it.hour * 60 + it.minute }
            val doses = dosesFor(s, today, today, now)
            doses.filter { !it.taken }.map { WidgetRow(it.med.str("name").orEmpty(), it.time, icon = "meds", screen = "Medicines") }
                .ifEmpty { listOf(WidgetRow(if (doses.isEmpty()) "No medicines due today" else "All medicines taken", icon = "done", screen = "Medicines")) }
        }
    }
}

/** What fits in `room` lines: a line for each section first, in order, then more of the long lists. */
fun fitRows(blocks: List<List<WidgetRow>>, room: Int): List<WidgetRow> {
    val kept = blocks.filter { it.isNotEmpty() }.take(maxOf(0, room))
    var spare = room - kept.size
    return kept.flatMap { rows ->
        val n = 1 + minOf(rows.size - 1, spare)
        spare -= n - 1
        val last = rows[n - 1]
        if (n == rows.size) rows
        else rows.take(n - 1) + WidgetRow(last.text, "+${rows.size - n} more", last.habit, last.water, last.icon, last.screen)
    }
}
