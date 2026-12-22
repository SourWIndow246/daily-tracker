package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import java.time.ZoneId

val MOODS = listOf("Rough", "Low", "Okay", "Good", "Great")
val ENERGIES = listOf("Drained", "Low", "Steady", "Good", "High")
val SLEEP_QUALITIES = listOf("Poor", "Fair", "Okay", "Good", "Excellent")
val NAP_PRESETS = listOf(20, 30, 45, 60, 90)

fun greeting(hour: Int, name: String): String {
    val base = if (hour < 12) "Good morning" else if (hour < 18) "Good afternoon" else "Good evening"
    return if (name.isBlank()) base else "$base, ${name.trim()}"
}

/** Minutes as "20 m", "1 h" or "1 h 35 m". */
fun fmtMinutes(total: Int): String {
    val h = total / 60
    val m = total % 60
    return if (h == 0) "$m m" else if (m == 0) "$h h" else "$h h $m m"
}

class DayHabit(val habit: Habit, val done: Boolean, val count: Int, val streak: Int, val resting: Boolean)

/** Everything the Today screen shows for one day, worked out away from the screen so it can be tested. */
class Day(s: Snapshot, val date: DateKey, zone: ZoneId = ZoneId.systemDefault()) {
    private val hidden = s.settings.hiddenCards
    fun shows(card: String) = card !in hidden

    val waterGoal = s.settings.waterGoal
    val paused = pausedOn(s.live("pauses"), date)
    val allHabits = habitsOf(s).filter { !it.archived }
    val habits: List<DayHabit> = if (paused) emptyList() else {
        val wso = s.settings.weekStartsOn
        // A resting habit stays listed, quietly, but out of the count.
        allHabits.filter { it.dueOn(date, wso) || it.restsOn(date) }
            .map { DayHabit(it, it.doneOn(date), it.countOn(date), it.streak(date, wso), it.restsOn(date)) }
    }
    val habitsDue = habits.count { !it.resting }
    val habitsDone = habits.count { !it.resting && it.done }

    /** Overdue and due, plus what was ticked off on this very day. */
    val tasks: List<Row> = s.live("tasks").filter { t ->
        val due = t.str("dueDate")
        val doneAt = t.long("doneAt")
        if (doneAt == null) due != null && due <= date else dateKeyOf(doneAt, zone) == date && (due ?: date) <= date
    }.sortedWith(compareBy<Row> { it.long("doneAt") != null }.thenByDescending { it.int("priority") }.thenBy { it.long("createdAt") })

    val glasses = s.on("waterLogs", date).firstOrNull()?.int("glasses") ?: 0
    val mood = s.on("moodLogs", date).firstOrNull()
    val sleep = s.on("sleepLogs", date).firstOrNull()
    val naps = s.on("naps", date).sortedBy { it.long("createdAt") }
    val journal = s.on("journal", date).firstOrNull()?.str("body").orEmpty()
    private val napMinutes = naps.sumOf { it.int("minutes") ?: 0 }

    /** Naps count toward the day's sleep, but a nap alone is not a night. */
    val sleepLine: String = when {
        sleep != null -> {
            val total = minOf(24 * 60, nightMinutes + napMinutes)
            "${fmtMinutes(total)} · ${SLEEP_QUALITIES[(sleep.int("quality") ?: 3) - 1]}"
        }
        napMinutes > 0 -> "Night not logged yet"
        else -> "Not logged yet"
    }
    private val nightMinutes: Int get() = Math.round((sleep?.num("hours") ?: 0.0) * 60).toInt()
    val napLine: String? = if (napMinutes == 0) null else {
        val naps = "${fmtMinutes(napMinutes)} ${if (naps.size == 1) "nap" else "naps"}"
        if (sleep == null) naps else "${fmtMinutes(nightMinutes)} at night + $naps"
    }

    class Part(val label: String, val done: Double, val detail: String? = null)

    /** The areas that make up the day. Habits fill gradually; the rest are done or not. */
    val parts: List<Part> = buildList {
        fun add(card: String, label: String, done: Boolean) { if (shows(card)) add(Part(label, if (done) 1.0 else 0.0)) }
        if (habitsDue > 0 && shows("habits")) {
            add(Part("Habits", habitsDone.toDouble() / habitsDue, "$habitsDone of $habitsDue".takeIf { habitsDone > 0 }))
        }
        add("health-mood", "Mood", mood != null)
        add("health-sleep", "Sleep", sleep != null)
        add("health-water", "Water", glasses >= waterGoal)
        add("journal-today", "Journal", journal.isNotBlank())
    }
    val progress: Float = if (parts.isEmpty()) 0f else (parts.sumOf { it.done } / parts.size).toFloat()
    val progressLine: String = run {
        val next = parts.firstOrNull { it.done < 1 }
        when {
            parts.isEmpty() -> "Nothing on your list today"
            next == null -> "All ${parts.size} areas done"
            else -> "${parts.count { it.done >= 1 }} of ${parts.size} areas done. Next: ${next.label}" +
                next.detail?.let { " ($it)" }.orEmpty()
        }
    }
}
