package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive

// Every part of the app, studied for the days `from`..`to`.

/** `screen` is where it is logged. */
enum class Area(val screen: String) {
    Mood("Today"), Sleep("Today"), Habits("Habits"), Money("Money"), Water("Today"), Steps("Steps"), Workouts("Today"),
    Weight("Weight"), Focus("Focus"), Tasks("Tasks"), Medicines("Medicines"), Journal("Journal"), Cycle("Cycle"),
}

/** `usualDays` is how long a task waits before it is done. */
class TaskFacts(val done: Int, val dated: Int, val onTime: Int, val overdue: Int, val open: Int, val usualDays: Double?)
/** One time of day of a medicine: how many of its doses were ticked, of how many due. */
class SlotRate(val time: String, val taken: Int, val due: Int) { val percent get() = (taken * 100.0 / due).roundToInt() }
class MedRate(val title: String, val times: List<SlotRate>) { val taken = times.sumOf { it.taken }; val due = times.sumOf { it.due } }
/** Percent done of what was due; null when nothing was. */
class HabitRate(val habit: Habit, val now: Int?, val before: Int?)
/** `perWeek` is kg a week; `goalOn` is when the goal would be met at that pace. */
class WeightFacts(val perWeek: Double?, val goalOn: DateKey?)

/** Days a weight pace needs before it means something, and how far ahead it may look. */
private const val PACE_SPAN = 14
private const val PACE_AHEAD = 730

private val Row.date: DateKey get() = str("date").orEmpty()

private fun partOfDay(hour: Int) = when (hour) { in 5..11 -> "Morning"; in 12..16 -> "Afternoon"; in 17..21 -> "Evening"; else -> "Night" }

class Areas(val s: Snapshot, val from: DateKey, val to: DateKey, val today: DateKey) {
    val base = Trends(s, from, to)
    private val settings = s.settings
    private val span = daysBetween(from, to) + 1
    private fun rows(table: String) = s.live(table).filter { it.date in from..to }
    private fun sums(table: String, field: String): Map<DateKey, Double> =
        rows(table).groupBy { it.date }.toSortedMap().mapValues { (_, r) -> r.sumOf { it.num(field) ?: 0.0 } }

    /** Today is still going, so what adds up during a day leaves it out, unless it is all there is. */
    private fun settled(days: List<DayValue>) = days.filter { it.first < today }.ifEmpty { days }

    /** With a zero for each idle day since the very first one. */
    private fun sinceFirst(first: DateKey?, byDay: Map<DateKey, Double>) =
        Study(if (first == null || byDay.isEmpty()) emptyList() else settled(filled(byDay, maxOf(first, from), to)))
    internal fun firstOf(table: String) = s.live(table).minOfOrNull { it.date }

    val mood by lazy { Study(base.moods.map { it.date to (it.num("mood") ?: 0.0) }) }
    val energy by lazy { Study(base.moods.mapNotNull { r -> r.num("energy")?.let { r.date to it } }) }
    val sleep by lazy { Study(base.sleepByDay, settings.sleepGoalHours) }
    val water by lazy { Study(settled(base.waters.map { it.date to (it.num("glasses") ?: 0.0) }), settings.waterGoal.toDouble()) }
    val steps by lazy { Study(settled(sums("stepLogs", "steps").toList()), settings.stepsGoal.toDouble()) }
    val workouts by lazy { sinceFirst(firstOf("workouts"), sums("workouts", "minutes")) }
    val focus by lazy { sinceFirst(firstOf("focusSessions"), sums("focusSessions", "minutes")) }
    /** Percent of each day's daily habits. */
    val habits by lazy { Study(settled(base.days.mapNotNull { d -> base.habitShare(d)?.let { d to it * 100 } })) }
    val weight by lazy { Study(dailyWeights(rows("weightLogs")).map { it.date to it.kg }) }
    val money by lazy { MoneyStudy(s, from, to) }
    val workoutMinutes: Int by lazy { base.workoutRows.sumOf { it.int("minutes") ?: 0 } }
    val focusMinutes: Int by lazy { sessions.sumOf { it.int("minutes") ?: 0 } }

    // Sleep

    val bedtime by lazy { usualTime(rows("sleepLogs").mapNotNull { it.str("bedTime") }) }
    val waking by lazy { usualTime(rows("sleepLogs").mapNotNull { it.str("wakeTime") }) }
    val sleepQuality by lazy { rows("sleepLogs").mapNotNull { it.num("quality") }.meanOrNull() }
    val naps by lazy { rows("naps") }
    /** Average hours when waking on a weekend, and on a weekday. */
    val weekendSleep: Pair<Double, Double>? by lazy {
        val (free, work) = sleep.days.partition { it.first.weekday() in setOf(0, 6) }
        if (free.size < 3 || work.size < 3) null else free.map { it.second }.average() to work.map { it.second }.average()
    }

    // Habits

    /** Every active habit, the best kept first and those with nothing due last. A habit younger than a day is left out. */
    val habitRates: List<HabitRate> by lazy {
        val week = settings.weekStartsOn
        val end = minOf(to, today.plusDays(-1))
        habitsOf(s).filter { !it.archived && it.created <= end }.map { h ->
            fun rate(a: DateKey, b: DateKey) = h.rate(a, b, week)?.let { (it * 100).roundToInt() }
            HabitRate(h, rate(minOf(from, end), end), if (h.created <= from.plusDays(-span)) rate(from.plusDays(-span), from.plusDays(-1)) else null)
        }.sortedByDescending { it.now ?: -1 }
    }
    /** Each bad habit with its clean days in this period. */
    val clean: List<Pair<BadHabit, Int>> by lazy { badHabitsOf(s).filter { it.row.bool("archived") != true }.map { b -> b to base.days.count(b::cleanOn) } }

    // Tasks

    internal val doneTasks by lazy { s.live("tasks").mapNotNull { t -> t.long("doneAt")?.let { dateKeyOf(it) to t } } }
    private val doneHere by lazy { doneTasks.filter { it.first in from..to } }
    val tasks by lazy { sinceFirst(doneTasks.minOfOrNull { it.first }, doneHere.groupBy { it.first }.mapValues { it.value.size.toDouble() }) }
    val taskFacts by lazy {
        val dated = doneHere.filter { it.second.str("dueDate") != null }
        val open = s.live("tasks").filter { it.long("doneAt") == null }
        TaskFacts(
            doneHere.size, dated.size, dated.count { (d, t) -> d <= t.str("dueDate").orEmpty() }, open.count { t -> t.str("dueDate")?.let { it < today } == true }, open.size,
            doneHere.map { (d, t) -> maxOf(0, daysBetween(dateKeyOf(t.long("createdAt") ?: 0), d)).toDouble() }.meanOrNull(),
        )
    }

    // Focus

    private val sessions by lazy { rows("focusSessions") }
    val focusSessions get() = sessions.size
    /** Minutes by part of the day, in the order of a day. */
    val focusParts: List<Pair<String, Int>> by lazy {
        val zone = ZoneId.systemDefault()
        val by = sessions.groupBy { r -> partOfDay(Instant.ofEpochMilli(r.long("startedAt") ?: 0).atZone(zone).hour) }
        listOf("Morning", "Afternoon", "Evening", "Night").map { p -> p to by[p].orEmpty().sumOf { it.int("minutes") ?: 0 } }
    }
    val focusTopics: List<Pair<String, Int>> by lazy {
        val tasks = s.all("tasks")
        sessions.groupBy { r -> r.str("taskId")?.let { tasks[it]?.str("title") } ?: r.str("label")?.ifBlank { null } ?: "Without a name" }
            .map { (name, r) -> name to r.sumOf { it.int("minutes") ?: 0 } }.sortedByDescending { it.second }
    }

    // Medicines

    val meds: List<MedRate> by lazy {
        val taken = rows("medLogs").filter { it.bool("taken") == true }.map { Triple(it.str("medicationId"), it.date, it.int("slot")) }.toSet()
        medsOf(s).filter { it.bool("archived") != true }.mapNotNull { m ->
            // Days logged from before it was added count too.
            val since = listOfNotNull(dateKeyOf(m.long("createdAt") ?: 0), taken.filter { it.first == m.id }.minOfOrNull { it.second }).min()
            val days = base.days.filter { it >= since }
            // When a time was added is not kept. One first ticked after the others was there by its first tick, and by the last change to the medicine.
            val changed = dateKeyOf(m.updatedAt).takeIf { m.updatedAt > (m.long("createdAt") ?: 0) }
            val ticked = s.live("medLogs").filter { it.bool("taken") == true && it.str("medicationId") == m.id }.groupBy { it.int("slot") }.mapValues { (_, r) -> r.minOf { it.date } }
            val slots = m.times.mapIndexed { i, time ->
                val began = if (changed == null || ticked.isEmpty() || ticked[i] == ticked.values.min()) since else listOfNotNull(ticked[i], changed).min()
                val due = days.filter { it >= began }.filter { d -> Triple(m.id, d, i) in taken || d < today }
                SlotRate(time, due.count { Triple(m.id, it, i) in taken }, due.size)
            }.filter { it.due > 0 }
            if (slots.isEmpty()) null else MedRate(m.medTitle, slots)
        }
    }
    /** Percent of all doses due that were taken. */
    val medShare: Double? by lazy { meds.sumOf { it.due }.takeIf { it > 0 }?.let { due -> meds.sumOf { it.taken } * 100.0 / due } }

    // Journal

    /** Words on each day written. */
    val journal by lazy {
        val words = rows("journal").mapNotNull { r -> r.str("body")?.trim()?.ifEmpty { null }?.let { r.date to it.split(Regex("\\s+")).size } }
        Study(words.groupBy({ it.first }, { it.second }).toSortedMap().map { (d, n) -> d to n.sum().toDouble() })
    }

    // Cycle

    private val cycle by lazy { Cycle(s.live("periodLogs"), today) }
    private val periods get() = cycle.periods
    /** The length the Cycle screen goes by, and how many cycles it rests on; null while it only assumes one. */
    val usualCycle: Int? by lazy { cycle.length.takeIf { cycle.used >= 2 } }
    val cyclesUsed: Int get() = cycle.used
    /** The first day of each finished cycle, and its length. */
    val cycles: List<Pair<DateKey, Int>> by lazy { periods.zipWithNext { a, b -> a.start to daysBetween(a.start, b.start) }.filter { it.second in 15..90 }.takeLast(12) }
    val periodDays: Double? by lazy { periods.filter { daysBetween(it.end, today) > 1 }.takeLast(6).map { it.length.toDouble() }.meanOrNull() }
    /** Days with each symptom in this period. */
    val symptoms: List<Pair<String, Int>> by lazy {
        rows("periodLogs").flatMap { r -> (r["symptoms"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }.distinct() }
            .groupingBy { it }.eachCount().map { (k, n) -> (SYMPTOMS.firstOrNull { it.first == k }?.second ?: k) to n }.sortedByDescending { it.second }
    }

    // Weight

    val weightFacts: WeightFacts by lazy {
        val d = weight.days
        if (d.size < 4 || daysBetween(d.first().first, d.last().first) < PACE_SPAN) return@lazy WeightFacts(null, null)
        // A straight line through all of them, so one odd day does not decide it.
        val x = d.map { daysBetween(d.first().first, it.first).toDouble() }
        val mx = x.average()
        val my = d.map { it.second }.average()
        val slope = x.indices.sumOf { (x[it] - mx) * (d[it].second - my) } / x.sumOf { (it - mx) * (it - mx) }
        val left = settings.goalWeightKg?.minus(my + slope * (x.last() - mx))
        val ahead = if (left == null || abs(slope * 7) < 0.05) null else (left / slope).takeIf { it > 0 && it <= PACE_AHEAD }
        WeightFacts(slope * 7, ahead?.let { d.last().first.plusDays(it.roundToInt()) })
    }

    /** Whether an area is in use. The everyday ones are always shown. */
    fun has(area: Area): Boolean = when (area) {
        Area.Steps -> s.live("stepLogs").isNotEmpty()
        Area.Focus -> s.live("focusSessions").isNotEmpty()
        Area.Tasks -> s.live("tasks").isNotEmpty()
        Area.Medicines -> s.live("medications").isNotEmpty()
        Area.Journal -> s.live("journal").isNotEmpty()
        Area.Cycle -> settings.cycleOn && s.live("periodLogs").isNotEmpty()
        else -> true
    }

    /** Whether the period before was logged from its start, so that counts can be compared. */
    fun fair(first: DateKey?): Boolean = coversBefore(first, from, span)

    /** The equally long period just before. */
    fun before(): Areas = Areas(s, from.plusDays(-span), from.plusDays(-1), today)
}

/** An area in a line: its key figure, and what to know about it. */
class Headline(val area: Area, val value: String, val note: String?)

private fun one(n: Double) = "%.1f".format(Locale.ROOT, n)

/** Every area in use, for the overview. */
fun headlines(now: Areas, before: Areas): List<Headline> = Area.entries.filter(now::has).map { area ->
    fun mean(a: Study, b: Study, show: (Double) -> String, diff: (Double) -> String = show) = a.average?.let { Headline(area, show(it), change(it, b.average, diff)) }
    // A count means little against days when nothing was being logged yet.
    fun counted(value: String, note: String?, first: DateKey?, a: Double, b: Double, show: (Double) -> String) =
        Headline(area, value, listOfNotNull(note, if (now.fair(first)) change(a, b, show) else null).joinToString(". ").ifEmpty { null })
    val unit = now.s.settings.weightUnit
    when (area) {
        Area.Mood -> mean(now.mood, before.mood, { "${one(it)} / 5" }, ::one)
        Area.Sleep -> mean(now.sleep, before.sleep, { "${one(it)} h" })
        Area.Habits -> mean(now.habits, before.habits, { "${it.roundToInt()}% done" }, { "${it.roundToInt()} points" })
        Area.Money -> now.money.let { m -> if (m.spending.total == 0L && m.income.total == 0L) null else Headline(area, "${roundMoney(m.spending.total.toDouble())} out", "${roundMoney(m.income.total.toDouble())} in") }
        Area.Water -> mean(now.water, before.water, { "${one(it)} glasses" }, ::one)
        Area.Steps -> mean(now.steps, before.steps, { grouped(it.toLong()) })?.let { Headline(area, "${it.value} a day", it.note) }
        Area.Workouts -> now.base.workouts.takeIf { it > 0 }?.let { n ->
            counted(fmtMinutes(now.workoutMinutes), plural(n, "workout"), now.firstOf("workouts"), now.workoutMinutes.toDouble(), before.workoutMinutes.toDouble()) { fmtMinutes(it.toInt()) }
        }
        Area.Weight -> now.weight.days.lastOrNull()?.let { (_, kg) -> Headline(area, weightText(kg, unit), now.weightFacts.perWeek?.let { "${weightDelta(it, unit)} a week" }) }
        Area.Focus -> now.focusSessions.takeIf { it > 0 }?.let { n ->
            counted(fmtMinutes(now.focusMinutes), plural(n, "session"), now.firstOf("focusSessions"), now.focusMinutes.toDouble(), before.focusMinutes.toDouble()) { fmtMinutes(it.toInt()) }
        }
        Area.Tasks -> now.taskFacts.let { t ->
            if (t.done == 0 && t.overdue == 0) null
            else counted("${t.done} done", if (t.overdue > 0) "${t.overdue} late" else null, now.doneTasks.minOfOrNull { it.first }, t.done.toDouble(), before.taskFacts.done.toDouble()) { "${it.toInt()}" }
        }
        Area.Medicines -> now.medShare?.let { Headline(area, "${it.roundToInt()}% taken", change(it, before.medShare) { d -> "${d.roundToInt()} points" }) }
        Area.Journal -> now.journal.days.size.takeIf { it > 0 }?.let { n -> counted("$n ${if (n == 1) "day" else "days"} written", null, now.firstOf("journal"), n.toDouble(), before.journal.days.size.toDouble()) { "${it.toInt()}" } }
        Area.Cycle -> now.usualCycle?.let { Headline(area, "$it days", "Usual cycle") }
    } ?: Headline(area, "Nothing yet", null)
}
