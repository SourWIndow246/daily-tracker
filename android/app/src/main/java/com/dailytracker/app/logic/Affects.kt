package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.Locale
import kotlin.math.abs
import kotlin.math.sqrt

/*
 * "What affects what", from src/features/insights/affects.logic.ts: plain sentences comparing the
 * person's own days. Everything is a pattern ("on days you..."), never a cause. ParityTest holds the
 * two versions to the same answers, down to the shuffles of the chance test.
 */

const val AFFECTS_DAYS = 90
const val AFFECTS_NEEDED = 14
const val AFFECTS_EXPLAINED =
    "Your days with and without each thing are compared, over your last 90 days. A finding only shows when there are at least 5 days on each side and the gap is bigger than chance would likely give. It shows a pattern, not a cause."
private const val GROUP_DAYS = 5
private const val SHUFFLES = 2000

/** All that is known about one day that has any log. */
internal class DayFacts(val date: DateKey, val waterGoal: Int) {
    var mood: Int? = null
    var energy: Int? = null
    var sleepHours: Double? = null
    var glasses: Int? = null
    var workoutMinutes = 0
    var spend = 0L
    var habitsDone = 0
    var tasksDone = 0
    val clean = HashMap<String, Boolean>()
}

internal fun dayFacts(s: Snapshot, from: DateKey, to: DateKey): List<DayFacts> {
    val days = java.util.TreeMap<DateKey, DayFacts>()
    fun each(table: String, block: DayFacts.(Row) -> Unit) = s.live(table).forEach { r -> r.str("date")?.takeIf { it in from..to }?.let { days.getOrPut(it) { DayFacts(it, s.settings.waterGoal) }.block(r) } }
    each("moodLogs") { mood = it.int("mood"); energy = it.int("energy") }
    each("sleepLogs") { sleepHours = it.num("hours") }
    each("waterLogs") { glasses = it.int("glasses") }
    each("workouts") { workoutMinutes += it.int("minutes") ?: 0 }
    each("expenses") { spend += it.amount }
    each("badHabitLogs") { clean[it.str("badHabitId").orEmpty()] = it.bool("clean") == true }
    // A nap counts toward a logged night, and does not make a day of its own.
    for ((date, naps) in s.live("naps").groupBy { it.str("date") }) days[date]?.let { d -> d.sleepHours = d.sleepHours?.let { h -> withNaps(h, naps.sumOf { it.int("minutes") ?: 0 }) } }
    val habits = s.live("habits").map { it.id }.toSet()
    // Two devices can each have ticked the same habit and day.
    val ticks = s.live("habitLogs").filter { it.bool("done") == true && it.str("habitId") in habits }.distinctBy { it.str("habitId") to it.str("date") }
    for (l in ticks) l.str("date")?.takeIf { it in from..to }?.let { days.getOrPut(it) { DayFacts(it, s.settings.waterGoal) }.habitsDone++ }
    for (t in s.live("tasks")) t.long("doneAt")?.let(::dateKeyOf)?.takeIf { it in from..to }?.let { days.getOrPut(it) { DayFacts(it, s.settings.waterGoal) }.tasksDone++ }
    return days.values.toList()
}

/** Something that splits days in two. `does` marks what a person does, over what they feel. */
private class Factor(val id: String, val measures: String, val lead: String, val yes: String, val no: String, val does: Boolean = true, val test: (DayFacts) -> Boolean?)

/** A number per day. `clause` ends the sentence, or is null when the gap rounds to nothing. */
private class Outcome(val id: String, val least: Double, val value: (DayFacts) -> Double?, val show: (Double) -> String, val clause: (Double, Boolean) -> String?)

/** One decimal, rounded the way the web app does. */
internal fun fixed1(n: Double): String = BigDecimal(n).setScale(1, RoundingMode.HALF_UP).toPlainString()
private fun round1(n: Double) = Math.round(n * 10) / 10.0
private fun amount(n: Double) = if (n % 1 == 0.0) "${n.toLong()}" else fixed1(n)

private fun outOfFive(id: String, value: (DayFacts) -> Int?) = Outcome(id, 0.3, { value(it)?.toDouble() }, { "${fixed1(round1(it))} out of 5" }) { by, more ->
    round1(by).takeIf { it > 0 }?.let { "your $id was ${fixed1(it)} ${if (more) "higher" else "lower"}" }
}

private val OUTCOMES = listOf(
    outOfFive("mood") { it.mood },
    outOfFive("energy") { it.energy },
    Outcome("sleep", 0.33, { it.sleepHours }, { h -> Math.round(h * 60).let { "${it / 60} h ${"%02d".format(Locale.ROOT, it % 60)} min" } }) { by, more ->
        (Math.round(by * 60 / 5) * 5).takeIf { it > 0 }?.let { "you slept $it minutes ${if (more) "more" else "less"}" }
    },
    Outcome("habits", 0.5, { it.habitsDone.toDouble() }, { "${fixed1(round1(it))} habits" }) { by, more ->
        round1(by).takeIf { it > 0 }?.let { "you did ${amount(it)} ${if (more) "more" else "fewer"} ${if (it == 1.0) "habit" else "habits"}" }
    },
    Outcome("spend", 5000.0, { it.spend.toDouble() }, { money(Math.round(it / 100) * 100) }) { by, more ->
        (Math.round(by / 1000) * 1000).takeIf { it > 0 }?.let { "you spent ${money(it)} ${if (more) "more" else "less"}" }
    },
    Outcome("water", 1.0, { it.glasses?.toDouble() }, { "${fixed1(round1(it))} glasses" }) { by, more ->
        round1(by).takeIf { it > 0 }?.let { "you drank ${amount(it)} ${if (more) "more" else "fewer"} ${if (it == 1.0) "glass" else "glasses"}" }
    },
)

private val FACTORS = listOf(
    Factor("sleep-7", "sleep", "On days you slept 7 hours or more", "Slept 7 hours or more", "Slept less than 7 hours") { d -> d.sleepHours?.let { it >= 7 } },
    Factor("workout", "workout", "On days you worked out", "Worked out", "No workout") { it.workoutMinutes > 0 },
    Factor("water-goal", "water", "On days you drank your water goal", "Reached the water goal", "Below the water goal") { d -> d.glasses?.let { it >= d.waterGoal } },
    Factor("mood-low", "mood", "On days your mood was low", "Mood 1 or 2", "Mood 3 or more", does = false) { d -> d.mood?.let { it <= 2 } },
    Factor("energy-high", "energy", "On days your energy was good", "Energy 4 or 5", "Energy 3 or less", does = false) { d -> d.energy?.let { it >= 4 } },
)

class Group(val label: String, val n: Int, val text: String)
/** `more`: the days with it had the higher number. */
class Finding(val id: String, val sentence: String, val strength: Double, val yes: Group, val no: Group, val more: Boolean = false, val by: Double = 0.0)
class Affects(val trackedDays: Int, val findings: List<Finding>)

/** The web app's small random generator, so the same days always give the same answer in both. */
private class Dice(seed: String) {
    private var a = seed.fold(-2128831035) { h, c -> (h xor c.code) * 16777619 }
    fun next(): Double {
        a += 0x6d2b79f5
        var t = (a xor (a ushr 15)) * (a or 1)
        t = t xor (t + (t xor (t ushr 7)) * (t or 61))
        return (t xor (t ushr 14)).toUInt().toDouble() / 4294967296.0
    }
}

private class Gap(val diff: Double, val strength: Double)

/** The gap between two groups' means, or null when it is small, unsure, or could well be chance. */
private fun compare(yes: List<Double>, no: List<Double>, seed: String): Gap? {
    if (yes.size < GROUP_DAYS || no.size < GROUP_DAYS || yes.size + no.size < AFFECTS_NEEDED) return null
    fun mean(x: List<Double>) = x.fold(0.0, Double::plus) / x.size
    fun spread(x: List<Double>, m: Double) = x.fold(0.0) { s, v -> s + (v - m) * (v - m) } / (x.size - 1)
    val my = mean(yes)
    val mn = mean(no)
    val vy = spread(yes, my)
    val vn = spread(no, mn)
    val diff = my - mn
    if (diff == 0.0) return null
    val t = diff / maxOf(sqrt(vy / yes.size + vn / no.size), 1e-9)
    val strength = (diff / maxOf(sqrt(((yes.size - 1) * vy + (no.size - 1) * vn) / (yes.size + no.size - 2)), 1e-9)).coerceIn(-10.0, 10.0)
    if (abs(t) < 2.4 || abs(strength) < 0.5) return null
    // Shuffle the days between the two groups: how often does chance alone make a gap this big?
    val all = (yes + no).toDoubleArray()
    val dice = Dice(seed)
    var asBig = 0
    repeat(SHUFFLES) {
        for (j in all.size - 1 downTo 1) { val k = (dice.next() * (j + 1)).toInt(); val x = all[j]; all[j] = all[k]; all[k] = x }
        var sy = 0.0
        var sn = 0.0
        for (j in all.indices) if (j < yes.size) sy += all[j] else sn += all[j]
        if (abs(sy / yes.size - sn / no.size) >= abs(diff) - 1e-12) asBig++
    }
    return if ((asBig + 1.0) / (SHUFFLES + 1) < 0.01) Gap(diff, strength) else null
}

/** The strongest few patterns. Slow enough to keep off the main thread. */
fun affectsOf(s: Snapshot, from: DateKey, to: DateKey): Affects {
    val days = dayFacts(s, from, to)
    if (days.size < AFFECTS_NEEDED) return Affects(days.size, emptyList())
    val quitting = s.live("badHabits").filter { !it.str("name").isNullOrBlank() }.map { h ->
        Factor("clean-${h.id}", "clean-${h.id}", "On days you stayed clean from ${h.str("name")!!.trim()}", "Stayed clean", "Did not stay clean") { it.clean[h.id] }
    }
    // Sleep to mood and mood to sleep are one pattern seen from both ends: the end you act on is kept.
    val best = LinkedHashMap<Set<String>, Pair<Factor, Finding>>()
    for (f in FACTORS + quitting) for (o in OUTCOMES) {
        if (f.measures == o.id) continue
        val yes = ArrayList<Double>()
        val no = ArrayList<Double>()
        for (d in days) { val side = f.test(d) ?: continue; val v = o.value(d) ?: continue; (if (side) yes else no) += v }
        val gap = compare(yes, no, "${f.id}|${o.id}") ?: continue
        if (abs(gap.diff) < o.least) continue
        val clause = o.clause(abs(gap.diff), gap.diff > 0) ?: continue
        val found = Finding("${f.id}:${o.id}", "${f.lead}, $clause.", abs(gap.strength), Group(f.yes, yes.size, o.show(yes.average())), Group(f.no, no.size, o.show(no.average())), gap.diff > 0, round1(abs(gap.diff)))
        val key = setOf(f.measures, o.id)
        val have = best[key]
        if (have == null || (if (f.does != have.first.does) f.does else found.strength > have.second.strength)) best[key] = f to found
    }
    val perFactor = HashMap<String, Int>()
    val top = best.values.sortedWith(compareByDescending<Pair<Factor, Finding>> { it.second.strength }.thenBy { it.second.id })
        .filter { (f, _) -> perFactor.merge(f.id, 1, Int::plus)!! <= 2 }.take(5).map { it.second }
    return Affects(days.size, top)
}
