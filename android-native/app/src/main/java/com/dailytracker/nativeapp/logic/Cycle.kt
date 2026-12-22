package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import kotlin.math.ceil
import kotlin.math.roundToInt

// Mirrors src/features/cycle. Everything here is an estimate from the person's own logs: it is not
// medical advice and must never be presented as contraception.

val FLOWS = listOf("spotting" to "Spotting", "light" to "Light", "medium" to "Medium", "heavy" to "Heavy")
val SYMPTOMS = listOf(
    "cramps" to "Cramps", "headache" to "Headache", "bloating" to "Bloating", "mood_swings" to "Mood swings",
    "tender_breasts" to "Tender breasts", "acne" to "Acne", "tired" to "Tired",
)
const val CYCLE_NOTICE = "Predictions are estimates from your own logs, not medical advice, and not for contraception."

private const val USED = 6

/** Start to start outside this is a missed log or noise, not a cycle. */
private val PLAUSIBLE = 15..90
private const val STALE_DAYS = 90
private const val LUTEAL_DAYS = 14

class Period(val start: DateKey, val end: DateKey, val spottingOnly: Boolean) {
    val length = daysBetween(start, end) + 1
}

private fun periodsOf(rows: List<Row>): List<Period> {
    val spotting = rows.groupBy { it.str("date").orEmpty() }.toSortedMap().mapValues { (_, day) -> day.all { it.str("flow") == "spotting" } }
    val groups = ArrayList<MutableList<DateKey>>()
    // One empty day inside a period does not end it.
    for (d in spotting.keys) {
        val last = groups.lastOrNull()
        if (last != null && daysBetween(last.last(), d) <= 2) last += d else groups += mutableListOf(d)
    }
    return groups.map { g -> Period(g.first(), g.last(), g.all { spotting[it] == true }) }
}

class Cycle(rows: List<Row>, private val today: DateKey) {
    /** Real periods up to today, oldest first. Spotting on its own is left out. */
    val periods: List<Period> = periodsOf(rows.filter { it.str("date").orEmpty() <= today }).filter { !it.spottingOnly }

    private val finished = periods.zipWithNext { a, b -> daysBetween(a.start, b.start) }.filter { it in PLAUSIBLE }.takeLast(USED)

    /** Typical days from one start to the next: 28 until two cycles are logged. */
    val length: Int = if (finished.size < 2) 28 else finished.average().roundToInt().coerceIn(21, 45)

    /** The newest period may still be going, so it only counts once it has ended. */
    val periodLength: Int = periods.filter { daysBetween(it.end, today) > 1 }.takeLast(USED).map { it.length }
        .let { if (it.isEmpty()) 5 else it.average().roundToInt().coerceIn(1, 10) }

    /** How many finished cycles the length is based on. */
    val used: Int = finished.size
    private val sinceStart: Int? = periods.lastOrNull()?.let { daysBetween(it.start, today) }

    /** The last period is so long ago that a guess would mean nothing. */
    val stale: Boolean = (sinceStart ?: 0) > STALE_DAYS
    private val lastStart: DateKey? = periods.lastOrNull()?.start?.takeIf { !stale }

    /** Day of the current cycle, from 1. */
    val day: Int? = sinceStart?.takeIf { !stale }?.plus(1)
    val next: DateKey? = lastStart?.plusDays(length)

    /** The next start may be this many days earlier or later. */
    val spread: Int = if (finished.size < 2) 3 else ceil((finished.max() - finished.min()) / 2.0).toInt().coerceIn(1, 5)

    val phrase: String? = next?.let {
        val n = daysBetween(today, it)
        fun days(d: Int) = "~$d ${if (d == 1) "day" else "days"}"
        if (n == 0) "Next period expected today" else if (n > 0) "Next period in ${days(n)}" else "Period may be ${days(-n)} late"
    }

    // Estimates for the calendar: three cycles ahead, from today on.
    private val starts = lastStart?.let { s -> (1..3).map { s.plusDays(length * it) } }.orEmpty()
    private fun fromToday(days: List<DateKey>) = days.filter { it >= today }.toSet()
    private val ovulations = starts.map { it.plusDays(-LUTEAL_DAYS) }
    val periodDays: Set<DateKey> = fromToday(starts.flatMap { s -> (0 until periodLength).map { s.plusDays(it) } })
    val ovulationDays: Set<DateKey> = fromToday(ovulations)
    val fertileDays: Set<DateKey> = fromToday(ovulations.flatMap { o -> (-5..1).map { o.plusDays(it) } })
}
