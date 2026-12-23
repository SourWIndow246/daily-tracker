package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.temporal.ChronoUnit
import java.util.Locale

// Mirrors src/features/weight. Weights are stored in kg and shown in the person's unit.

private const val KG_PER_LB = 0.45359237

/** How many days back a weigh-in can still be changed. */
const val WEIGHT_EDIT_DAYS = 2

fun daysBetween(a: DateKey, b: DateKey): Int = ChronoUnit.DAYS.between(a.date(), b.date()).toInt()

class DayWeight(val date: DateKey, val kg: Double)

private val byTime = compareBy<Row>({ it.str("time").orEmpty() }, { it.long("createdAt") }, { it.id })

/** One weight per day, the latest weigh-in, oldest day first. */
fun dailyWeights(rows: List<Row>): List<DayWeight> =
    rows.groupBy { it.str("date").orEmpty() }.toSortedMap().map { (date, day) -> DayWeight(date, day.maxWith(byTime).num("weightKg") ?: 0.0) }

/** For each day, the mean of the days logged in the seven calendar days ending on it. */
fun movingAverage(days: List<DayWeight>): List<Double> {
    var start = 0
    return days.mapIndexed { i, d ->
        while (daysBetween(days[start].date, d.date) >= 7) start++
        days.subList(start, i + 1).sumOf { it.kg } / (i + 1 - start)
    }
}

/** Kilograms gained since about a week ago, or null when there is nothing recent enough to compare with. */
fun weekChange(days: List<DayWeight>, today: DateKey): Double? {
    val now = days.lastOrNull { it.date <= today } ?: return null
    val then = days.lastOrNull { it.date <= today.plusDays(-7) } ?: return null
    return if (then.date == now.date || then.date < today.plusDays(-14)) null else now.kg - then.kg
}

/** `time` is when it was typed, for today only: a weight filled in later has no known time. */
fun Edit.logWeight(kg: Double, date: DateKey, note: String, time: String?) =
    create("weightLogs", "weightKg" to kg, "date" to date, "note" to noteOf(note), "time" to (time ?: Unset), "source" to "manual")

/**
 * A corrected reading from Health Connect becomes the person's own entry, and the reading itself
 * stays behind as deleted. Changed in place, it would be read again as one that is missing.
 */
fun Edit.changeWeight(row: Row, kg: Double, date: DateKey, note: String) {
    fun hundredths(v: Double) = Math.round(v * 100)
    val moved = date != row.str("date") || hundredths(kg) != hundredths(row.num("weightKg") ?: 0.0)
    if (row.str("source") == HEALTH && moved) {
        remove("weightLogs", row.id)
        logWeight(kg, date, note, row.str("time"))
    } else update("weightLogs", row.id, "weightKg" to kg, "date" to date, "note" to noteOf(note))
}

fun canEditWeight(date: DateKey, today: DateKey): Boolean = date in today.plusDays(-WEIGHT_EDIT_DAYS)..today

/** Typed weight to kg, or null when it is not a number or is not a plausible weight (20 to 500 kg). */
fun parseWeight(text: String, unit: String): Double? {
    val t = text.trim().replace(Regex("(?i)\\s*(kgs?|lbs?|pounds?)\\.?$"), "")
    if (!t.matches(Regex("\\d+([.,]\\d+)?"))) return null
    val n = t.replace(',', '.').toDouble()
    val kg = Math.round((if (unit == "lb") n * KG_PER_LB else n) * 1000) / 1000.0
    return kg.takeIf { it in 20.0..500.0 }
}

fun inUnit(kg: Double, unit: String): Double = if (unit == "lb") kg / KG_PER_LB else kg
fun weightNumber(kg: Double, unit: String): String = "%.1f".format(Locale.ROOT, inUnit(kg, unit))
fun weightText(kg: Double, unit: String): String = "${weightNumber(kg, unit)} $unit"

fun weightDelta(kg: Double, unit: String): String {
    val size = "%.1f".format(Locale.ROOT, Math.abs(inUnit(kg, unit)))
    return (if (size == "0.0") "" else if (kg > 0) "+" else "-") + "$size $unit"
}
