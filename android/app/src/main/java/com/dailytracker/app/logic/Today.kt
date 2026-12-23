package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.ZoneId

val MOODS = listOf("Rough", "Low", "Okay", "Good", "Great")
val MOOD_TAGS = listOf("work", "family", "exercise", "social", "sick", "stressed", "outdoors")
val ENERGIES = listOf("Drained", "Low", "Steady", "Good", "High")
val SLEEP_QUALITIES = listOf("Poor", "Fair", "Okay", "Good", "Excellent")
val NAP_PRESETS = listOf(20, 30, 45, 60, 90)

fun greeting(hour: Int, name: String): String {
    val base = if (hour < 12) "Good morning" else if (hour < 18) "Good afternoon" else "Good evening"
    return if (name.isBlank()) base else "$base, ${name.trim()}"
}

fun moodQuestion(date: DateKey, today: DateKey): String = if (date == today) "How are you today?" else "How were you?"

/** Minutes as "20 m", "1 h" or "1 h 35 m". */
fun fmtMinutes(total: Int): String {
    val h = total / 60
    val m = total % 60
    return if (h == 0) "$m m" else if (m == 0) "$h h" else "$h h $m m"
}

/** Reads the saved count, so quick taps build on each other. */
fun Edit.addWater(date: DateKey, by: Int) {
    val now = live("waterLogs").firstOrNull { it.str("date") == date }?.int("glasses") ?: 0
    if (now + by >= 0) upsertForDate("waterLogs", date, "glasses" to now + by)
}

/** Every card Today can show, in its usual order. The ids are the web app's. */
val TODAY_CARDS = listOf(
    "health-mood" to "Mood", "habits" to "Habits", "health-water" to "Water", "tasks-today" to "Tasks", "meds-today" to "Medicines",
    "steps-today" to "Steps", "health-sleep" to "Sleep", "weight-today" to "Weight", "cycle-today" to "Cycle",
    "money-spend-today" to "Spending", "journal-today" to "Journal",
)

/** Every card: the person's own order first, then the rest in the usual one. */
fun orderedCards(own: List<String>): List<String> {
    val all = TODAY_CARDS.map { it.first }
    return own.filter { it in all }.distinct().let { it + (all - it.toSet()) }
}

/** `id` swapped with the next card that can be seen in the list, up (-1) or down (1). */
fun movedCard(all: List<String>, seen: List<String>, id: String, by: Int): List<String> {
    val other = seen.getOrNull(seen.indexOf(id) + by) ?: return all
    return all.map { if (it == id) other else if (it == other) id else it }
}

/** Energy when only a mood was picked: in the middle, and shown as such until it is changed. */
private const val USUAL_ENERGY = 3

/** `energy` null keeps what is stored. */
fun Edit.saveMood(date: DateKey, mood: Int, energy: Int?) {
    val old = live("moodLogs").firstOrNull { it.str("date") == date }
    val fresh = if (old == null) arrayOf<Pair<String, Any?>>("tags" to emptyList<String>()) else emptyArray()
    upsertForDate("moodLogs", date, "mood" to mood, "energy" to (energy ?: old?.int("energy") ?: USUAL_ENERGY), *fresh)
}

class DayHabit(val habit: Habit, val done: Boolean, val count: Int, val streak: Int, val resting: Boolean, val week: List<Boolean>)

/** Everything the Today screen shows for one day, worked out away from the screen so it can be tested. */
class Day(s: Snapshot, val date: DateKey, zone: ZoneId = ZoneId.systemDefault()) {
    private val hidden = s.settings.hiddenCards
    fun shows(card: String) = card !in hidden

    /** The cards to show: the person's own order first, then the rest in the usual one. */
    val cards: List<String> = orderedCards(s.settings.cardOrder).filter { shows(it) }

    val waterGoal = s.settings.waterGoal
    val paused = pausedOn(s.live("pauses"), date)
    val allHabits = habitsOf(s).filter { !it.archived }
    val habits: List<DayHabit> = if (paused) emptyList() else {
        val wso = s.settings.weekStartsOn
        // A resting habit stays listed, quietly, but out of the count.
        allHabits.filter { it.dueOn(date, wso) || it.restsOn(date) }
            .map { DayHabit(it, it.doneOn(date), it.countOn(date), it.streak(date, wso), it.restsOn(date), it.lastDays(date)) }
    }
    val habitsDue = habits.count { !it.resting }
    val habitsDone = habits.count { !it.resting && it.done }

    /** Overdue and due, plus what was ticked off on this very day. */
    val tasks: List<Row> = s.live("tasks").filter { t ->
        val due = t.str("dueDate")
        val doneAt = t.long("doneAt")
        if (doneAt == null) due != null && due <= date else dateKeyOf(doneAt, zone) == date && (due ?: date) <= date
    }.sortedWith(compareBy<Row> { it.long("doneAt") != null }.thenByDescending { it.int("priority") }.thenBy { it.long("createdAt") })

    val hasDoses = dosesFor(s, date, date, 0).isNotEmpty()
    val spent = s.on("expenses", date).sumOf { it.amount }
    val steps: Int? = s.on("stepLogs", date).firstOrNull()?.int("steps")
    val stepsGoal = s.settings.stepsGoal
    val weightUnit = s.settings.weightUnit
    val weighIn: DayWeight? = dailyWeights(s.live("weightLogs")).lastOrNull { it.date <= date }
    val cycle: Cycle? = if (s.settings.cycleOn) Cycle(s.live("periodLogs"), date) else null

    val glasses = s.on("waterLogs", date).firstOrNull()?.int("glasses") ?: 0
    val mood = s.on("moodLogs", date).firstOrNull()

    /** Tags used on any day, so your own stay on offer. */
    val knownTags: List<String> = s.live("moodLogs").flatMap { it.tags }.distinct()
    val sleep = s.on("sleepLogs", date).firstOrNull()
    val naps = s.on("naps", date).sortedBy { it.long("createdAt") }
    val journal = s.on("journal", date).firstOrNull()?.str("body").orEmpty()

    /** The bed and wake times of the night before this one, to start a new entry from. */
    val lastNight: Pair<String, String> = s.live("sleepLogs").filter { it.str("date").orEmpty() < date }.maxByOrNull { it.str("date").orEmpty() }
        .let { (it?.str("bedTime") ?: "23:00") to (it?.str("wakeTime") ?: "07:00") }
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

    /** `card` is where on Today it is done. */
    class Part(val card: String, val label: String, val done: Double, val detail: String? = null)

    /** The areas that make up the day. Habits fill gradually; the rest are done or not. */
    val parts: List<Part> = buildList {
        fun add(card: String, label: String, done: Boolean) { if (shows(card)) add(Part(card, label, if (done) 1.0 else 0.0)) }
        if (habitsDue > 0 && shows("habits")) {
            add(Part("habits", "Habits", habitsDone.toDouble() / habitsDue, "$habitsDone of $habitsDue".takeIf { habitsDone > 0 }))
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
