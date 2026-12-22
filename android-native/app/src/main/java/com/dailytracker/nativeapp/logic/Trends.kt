package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import java.util.Locale
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive

// Mirrors src/features/insights and src/features/health.

private fun List<Double>.mean(): Double? = if (isEmpty()) null else average()
private fun one(n: Double) = "%.1f".format(Locale.ROOT, n)

/** Everything the Trends screens show for the days `from`..`to`. */
class Trends(val s: Snapshot, val from: DateKey, val to: DateKey) {
    val days = generateSequence(from) { it.plusDays(1) }.takeWhile { it <= to }.toList()
    private fun rows(table: String) = s.live(table).filter { it.str("date").orEmpty() in from..to }.sortedBy { it.str("date") }

    val moods = rows("moodLogs")
    val waters = rows("waterLogs")
    val workoutRows = rows("workouts")
    private val napMinutes = rows("naps").groupBy { it.str("date") }.mapValues { (_, n) -> n.sumOf { it.int("minutes") ?: 0 } }

    /** Hours slept per logged night, that day's naps included. A nap alone is not a night. */
    val sleepByDay: List<Pair<DateKey, Double>> = rows("sleepLogs").map { r ->
        val date = r.str("date").orEmpty()
        date to minOf(24.0, (r.num("hours") ?: 0.0) + (napMinutes[date] ?: 0) / 60.0)
    }
    val spendByDay: List<Pair<DateKey, Long>> = rows("expenses").groupBy { it.str("date").orEmpty() }.map { (d, e) -> d to e.sumOf { it.amount } }

    val mood: Double? = moods.mapNotNull { it.num("mood") }.mean()
    val sleep: Double? = sleepByDay.map { it.second }.mean()
    val workouts: Int = workoutRows.size
    val spent: Long = spendByDay.sumOf { it.second }

    private val daily by lazy { habitsOf(s).filter { !it.archived && it.perWeek == null } }
    private val shares by lazy { days.associateWith(::shareOn) }
    private fun shareOn(date: DateKey): Double? = daily.filter { it.dueOn(date, 1) }.map { if (it.doneOn(date)) 1.0 else 0.0 }.mean()

    /** Share of the day's daily habits that got done; null when none were due. */
    fun habitShare(date: DateKey): Double? = if (date in shares) shares[date] else shareOn(date)
    val habits: Double? by lazy { shares.values.filterNotNull().mean() }

    private val moodOn = moods.associate { it.str("date") to (it.num("mood") ?: 0.0) }
    private val sleepOn = sleepByDay.toMap()
    private val waterOn = waters.associate { it.str("date") to (it.num("glasses") ?: 0.0) }

    /** 0..1, the mean of what was logged that day; null for a day with nothing. */
    fun score(date: DateKey): Double? = listOfNotNull(
        habitShare(date), moodOn[date]?.div(5), sleepOn[date]?.div(s.settings.sleepGoalHours)?.coerceAtMost(1.0),
        waterOn[date]?.div(s.settings.waterGoal)?.coerceAtMost(1.0),
    ).mean()

    /** 0 = Sunday. The weekday with the best average score. */
    fun bestWeekday(): Int? =
        days.mapNotNull { d -> score(d)?.let { d.weekday() to it } }.groupBy({ it.first }, { it.second }).maxByOrNull { it.value.average() }?.key

    /** The equally long period just before this one. */
    fun before(): Trends = Trends(s, from.plusDays(-days.size), from.plusDays(-1))

    fun review(): List<String> = buildList {
        sleep?.let {
            val diff = Math.round((it - s.settings.sleepGoalHours) * 10) / 10.0
            val against = if (diff == 0.0) "right on your goal" else "${one(Math.abs(diff))} h ${if (diff < 0) "under" else "over"} your goal"
            add("You slept ${one(it)} h on average, $against.")
        }
        mood?.let { add("Your mood averaged ${one(it)} out of 5.") }
        habits?.let { add("You completed ${Math.round(it * 100)}% of your daily habits.") }
        if (workouts > 0) add("You logged $workouts ${if (workouts == 1) "workout" else "workouts"}.")
        if (spent > 0) add("You spent ${money(spent)}.")
    }.ifEmpty { listOf("Nothing logged in this period yet. Log your day and your review will appear here.") }
}

/** Active habits with a streak, longest first; a week counts as seven days. */
fun topStreaks(s: Snapshot, today: DateKey): List<Pair<Habit, Int>> =
    habitsOf(s).filter { !it.archived }.map { it to it.streak(today, s.settings.weekStartsOn) }.filter { it.second > 0 }
        .sortedByDescending { (h, n) -> if (h.perWeek == null) n else n * 7 }.take(5)

val Row.tags: List<String> get() = (this["tags"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }

/** How much higher mood is on days with a tag than without. */
class TagImpact(val tag: String, val diff: Double) {
    val text: String = one(Math.abs(diff)).let {
        if (it == "0.0") "Your mood looks the same on days tagged $tag." else "You feel about $it ${if (diff > 0) "better" else "lower"} on days tagged $tag."
    }
}

/** Only tags used on at least three days, and missing on at least one. */
fun tagImpacts(moods: List<Row>): List<TagImpact> = moods.flatMap { it.tags }.distinct().mapNotNull { tag ->
    val (with, without) = moods.partition { tag in it.tags }.toList().map { g -> g.mapNotNull { it.num("mood") } }
    if (with.size < 3 || without.isEmpty()) null else TagImpact(tag, with.average() - without.average())
}.sortedByDescending { it.diff }

/** Days in a row that met the goal. Today may still be short. */
fun waterStreak(rows: List<Row>, goal: Int, today: DateKey): Int {
    val met = rows.filter { (it.int("glasses") ?: 0) >= goal }.mapNotNull { it.str("date") }.toSet()
    return generateSequence(if (today in met) today else today.plusDays(-1)) { it.plusDays(-1) }.takeWhile { it in met }.count()
}

/** Minutes per week, by the week's first day. */
fun workoutWeeks(rows: List<Row>, weekStartsOn: Int): Map<DateKey, Int> =
    rows.groupBy { it.str("date").orEmpty().weekStart(weekStartsOn) }.toSortedMap().mapValues { (_, w) -> w.sumOf { it.int("minutes") ?: 0 } }

/** "Up 0.5 vs previous". Null when there is nothing worth saying. */
fun change(now: Double?, before: Double?, show: (Double) -> String): String? {
    if (now == null || before == null || (now == 0.0 && before == 0.0)) return null
    if (before == 0.0) return "First this period"
    val size = show(Math.abs(now - before))
    return if (size.none { it in '1'..'9' }) "No change vs previous" else "${if (now > before) "Up" else "Down"} $size vs previous"
}
