package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.DayOfWeek
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

// What can be read from any run of daily numbers. Every area on Trends is studied the same way.

typealias DayValue = Pair<DateKey, Double>

enum class Drift { Up, Down, Steady }

private const val DRIFT_DAYS = 8
private const val WEEKDAY_TIMES = 3
/** A difference under a twentieth of the average is not worth pointing out. */
private const val NOTABLE = 0.05

internal fun List<Double>.meanOrNull(): Double? = if (isEmpty()) null else average()
private fun spreadOf(v: List<Double>) = v.average().let { m -> v.sumOf { (it - m) * (it - m) } / (v.size - 1) }

/** 0 = Sunday, as `DateKey.weekday()`. */
fun weekdayName(n: Int, style: TextStyle = TextStyle.FULL): String = DayOfWeek.of(if (n == 0) 7 else n).getDisplayName(style, Locale.UK)

/** `days` is oldest first, one value a day. */
class Study(val days: List<DayValue>, val goal: Double? = null) {
    private val values = days.map { it.second }
    val average: Double? = values.meanOrNull()
    val total: Double = values.sum()

    /** The newest day wins a tie. */
    val high: DayValue? = days.maxWithOrNull(compareBy({ it.second }, { it.first }))
    val low: DayValue? = days.minWithOrNull(compareBy<DayValue> { it.second }.thenByDescending { it.first })

    /** Days that reached the goal. */
    val met: Int? = goal?.let { g -> values.count { it >= g } }

    /** Mean by weekday. Empty until most weekdays have come round three times. */
    val weekdays: Map<Int, Double> =
        days.groupBy({ it.first.weekday() }, { it.second }).filterValues { it.size >= WEEKDAY_TIMES }.mapValues { it.value.average() }.takeIf { it.size >= 5 }.orEmpty()
    private val uneven = weekdays.isNotEmpty() && weekdays.values.max() - weekdays.values.min() > abs(average ?: 0.0) * NOTABLE
    /** The weekday with the highest and the lowest mean; null when they hardly differ or several share it. */
    val best: Int? = if (uneven) only(weekdays.values.max()) else null
    val worst: Int? = if (uneven) only(weekdays.values.min()) else null

    /** Named only when it stands apart from the other days by more than chance: one odd day does not make a habit. */
    private fun only(mean: Double): Int? = weekdays.filterValues { it == mean }.keys.singleOrNull()?.takeIf { day ->
        val (on, off) = days.partition { it.first.weekday() == day }.let { (a, b) -> a.map { it.second } to b.map { it.second } }
        abs(on.average() - off.average()) >= 2 * sqrt(spreadOf(on) / on.size + spreadOf(off) / off.size)
    }

    /** The later half against the earlier one; null with too few days to tell. */
    val drift: Drift? = if (values.size < DRIFT_DAYS) null else {
        val early = values.take(values.size / 2)
        val late = values.drop(values.size / 2)
        val by = late.average() - early.average()
        val noise = sqrt(spreadOf(early) / early.size + spreadOf(late) / late.size)
        if (abs(by) <= abs(average ?: 0.0) * NOTABLE || abs(by) < 2 * noise) Drift.Steady else if (by > 0) Drift.Up else Drift.Down
    }
}

/** Every day from `from` to `to`, with 0 where nothing happened. */
fun filled(byDay: Map<DateKey, Double>, from: DateKey, to: DateKey): List<DayValue> =
    generateSequence(from) { it.plusDays(1) }.takeWhile { it <= to }.map { it to (byDay[it] ?: 0.0) }.toList()

/** Whether logging had begun by the start of the `span` days before `from`, give or take a day. */
fun coversBefore(first: DateKey?, from: DateKey, span: Int): Boolean = first != null && first <= from.plusDays(-span + 1)

/** The usual time of day in minutes, and how far off it a day typically is. Works across midnight. */
fun usualTime(times: List<String>): Pair<Int, Int>? {
    if (times.isEmpty()) return null
    val angles = times.map { minutesOf(it) / 1440.0 * 2 * PI }
    val x = angles.sumOf { cos(it) }
    val y = angles.sumOf { sin(it) }
    // Times spread evenly round the clock have no middle.
    if (hypot(x, y) / times.size < 0.1) return null
    val usual = ((atan2(y, x) / (2 * PI) * 1440).roundToInt() + 1440) % 1440
    val off = times.map { t -> abs(minutesOf(t) - usual).let { minOf(it, 1440 - it) } }.average().roundToInt()
    return usual to off
}

/** 1350 -> "22:30". Any number of minutes, before or after midnight. */
fun clockTime(minutes: Int): String = Math.floorMod(minutes, 1440).let { "%02d:%02d".format(Locale.ROOT, it / 60, it % 60) }

fun plural(n: Int, one: String, many: String = one + "s"): String = "$n ${if (n == 1) one else many}"
