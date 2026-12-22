package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

// The month in a few slides. Mirrors src/features/insights/recap.*; ParityTest keeps them the same.

/** One full-screen slide. `big` is a number, or a whole sentence on the last one. */
class Slide(val id: String, val kicker: String, val big: String, val caption: String, val detail: String, val tone: String)

/** `underBudget` is what was left of the month's budgets, once the month is over. */
class Recap(val month: String, val daysLogged: Int, val underBudget: Long?, val slides: List<Slide>)

private val DAY = DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.UK)
private val NAME = DateTimeFormatter.ofPattern("MMMM", Locale.UK)
fun monthWord(month: String): String = YearMonth.parse(month).format(NAME)
private fun count(n: Int, one: String) = "$n $one${if (n == 1) "" else "s"}"

private fun longestRun(dates: Collection<DateKey>): Int {
    var best = 0
    var run = 0
    var before: DateKey? = null
    for (d in dates.toSortedSet()) { run = if (before?.plusDays(1) == d) run + 1 else 1; best = maxOf(best, run); before = d }
    return best
}

/** What the month's budgets had left, counting the ones that existed then. Null when nothing was. */
private fun leftOver(s: Snapshot, month: String, spent: Long): Long? {
    val zone = ZoneId.systemDefault()
    fun at(d: LocalDate) = d.atStartOfDay(zone).toInstant().toEpochMilli()
    val ym = YearMonth.parse(month)
    val start = at(ym.atDay(1))
    val end = at(ym.plusMonths(1).atDay(1))
    val limits = s.all("budgets").values.filter { (it.long("createdAt") ?: 0) < end && (it.long("deletedAt") ?: Long.MAX_VALUE) >= start }.sumOf { it.long("monthlyLimit") ?: 0 }
    return (limits - spent).takeIf { limits > 0 && it > 0 }
}

fun recapOf(s: Snapshot, month: String, today: DateKey, finding: Finding?): Recap {
    val ym = YearMonth.parse(month)
    val from = ym.atDay(1).key()
    val to = ym.atEndOfMonth().key()
    fun rows(table: String) = s.live(table).filter { it.str("date").orEmpty() in from..to }
    val days = dayFacts(s, from, to)
    val journal = rows("journal").filter { !it.str("body").isNullOrBlank() }
    val logged = (days.map { it.date } + journal.mapNotNull { it.str("date") }).toSet().size
    val spent = rows("expenses").sumOf { it.amount }
    val under = if (to < today && spent > 0) leftOver(s, month, spent) else null
    val slides = buildList {
        add(Slide("days", "Your ${monthWord(month)}", "$logged", if (logged == 1) "day logged" else "days logged", "Out of ${ym.lengthOfMonth()}. Every one counts.", "teal"))

        val done = rows("habitLogs").filter { it.bool("done") == true }.groupBy({ it.str("habitId") }, { it.str("date").orEmpty() })
        val habits = s.live("habits").sortedBy { it.num("order") ?: 0.0 }.mapNotNull { h -> done[h.id]?.let { h.str("name").orEmpty() to it.toSet() } }
        if (habits.isNotEmpty()) {
            val longest = habits.maxBy { longestRun(it.second) }
            val most = habits.maxBy { it.second.size }
            val run = longestRun(longest.second)
            add(Slide("habits", "Habits", "$run", if (run == 1) "day, your best streak" else "days in a row, your best streak", "${longest.first} went the longest. You did ${most.first} most often: ${count(most.second.size, "time")}.", "emerald"))
        }
        val moods = days.filter { it.mood != null }
        if (moods.isNotEmpty()) {
            val best = moods.maxBy { it.mood!! }
            add(Slide("mood", "Mood", fixed1(moods.sumOf { it.mood!! }.toDouble() / moods.size), "average mood, out of 5", "Your best day was ${best.date.date().format(DAY)}: ${MOODS[best.mood!! - 1]}.", "amber"))
        }
        val nights = days.mapNotNull { it.sleepHours }
        if (nights.isNotEmpty()) {
            val m = Math.round(nights.fold(0.0, Double::plus) / nights.size * 60)
            add(Slide("sleep", "Sleep", "${m / 60} h ${"%02d".format(Locale.ROOT, m % 60)} min", "average night", "Across ${count(nights.size, "night")} you logged.", "indigo"))
        }
        val water = days.mapNotNull { it.glasses }
        if (water.isNotEmpty()) {
            val met = water.count { it >= s.settings.waterGoal }
            add(Slide("water", "Water", "$met", if (met == 1) "day at your water goal" else "days at your water goal", "Out of ${count(water.size, "day")} you logged water.", "sky"))
        }
        val workouts = rows("workouts")
        if (workouts.isNotEmpty()) add(Slide("workouts", "Movement", "${workouts.sumOf { it.int("minutes") ?: 0 }}", "minutes of workouts", "${count(workouts.size, "workout")} this month.", "orange"))
        val top = rows("expenses").groupBy { it.str("category").orEmpty() }.mapValues { (_, e) -> e.sumOf { it.amount } }.maxByOrNull { it.value }
        if (top != null) add(Slide("money", "Money", money(Math.round(spent / 100.0) * 100), "spent", "Most of it went to ${top.key}: ${money(top.value)}.", "rose"))
        if (journal.isNotEmpty()) {
            val words = journal.sumOf { it.str("body")!!.trim().split(Regex("\\s+")).size }
            add(Slide("journal", "Journal", "${journal.size}", if (journal.size == 1) "journal entry" else "journal entries", "${count(words, "word")} in all.", "violet"))
        }
        val clean = rows("badHabitLogs").filter { it.bool("clean") == true }.map { it.str("date") }.toSet().size
        if (clean > 0) add(Slide("clean", "Bad habits", "$clean", if (clean == 1) "clean day" else "clean days", "Days you stayed clean of something you are quitting.", "lime"))
        if (finding != null) add(Slide("finding", "What affects what", finding.sentence, "A pattern in your own days, not a cause.", "${finding.yes.label}: ${finding.yes.text}. ${finding.no.label}: ${finding.no.text}.", "teal"))
    }
    return Recap(month, logged, under, slides)
}

/** Days of the month with anything logged; a light count, not the whole recap. */
fun daysLogged(s: Snapshot, month: String): Int {
    val dates = HashSet<String>()
    for (t in listOf("moodLogs", "sleepLogs", "waterLogs", "journal", "workouts", "habitLogs")) for (r in s.live(t)) {
        if (r.str("date").orEmpty().startsWith(month) && (t != "habitLogs" || r.bool("done") == true)) dates += r.str("date")!!
    }
    return dates.size
}

/** Months with fewer logged days than this are not worth a recap. */
private const val WORTH = 3

/** The month worth showing: this one once it has three days, else the last one, else none. */
fun recapMonth(s: Snapshot, today: DateKey): String? = listOf(today.month, plusMonths(today.month, -1)).firstOrNull { daysLogged(s, it) >= WORTH }

/** Last month, offered on Today during the first week of a new one. */
fun recapOffer(s: Snapshot, today: DateKey): String? = plusMonths(today.month, -1).takeIf { today.date().dayOfMonth <= 7 && daysLogged(s, it) >= WORTH }

/** The totals for the last slide and the picture to share. Numbers only: nothing the person wrote. */
val Recap.tiles: List<Pair<String, String>> get() = slides.mapNotNull { s ->
    fun days() = "${s.big} day${if (s.big == "1") "" else "s"}"
    when (s.id) {
        "habits" -> "Best habit streak" to days()
        "mood" -> "Average mood" to "${s.big} / 5"
        "sleep" -> "Average sleep" to s.big
        "water" -> "Water goal met" to days()
        "workouts" -> "Workouts" to "${s.big} min"
        "money" -> "Spent" to s.big
        "journal" -> "Journal entries" to s.big
        "clean" -> "Clean days" to days()
        else -> null
    }
}

private val NUMBER = Regex("[0-9][0-9,]*(\\.[0-9]+)?")

/** The text with every number in it at `t` of the way up, in the same style, so it can count up. */
fun counting(text: String, t: Float): String = if (t >= 1f) text else NUMBER.replace(text) { m ->
    val s = m.value
    val n = s.replace(",", "").toDouble() * t
    when {
        '.' in s -> "%.${s.substringAfter('.').length}f".format(Locale.ROOT, n)
        text.contains(" min") && m.range.first > 0 -> "%0${s.length}d".format(Locale.ROOT, Math.round(n))
        else -> grouped(Math.round(n))
    }
}
