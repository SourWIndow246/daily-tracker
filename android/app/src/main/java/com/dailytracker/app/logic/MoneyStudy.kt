package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong

// The detailed look at money, both ways. Spending follows src/features/insights/money.logic.ts;
// income is studied the same way, and by month, since most of it comes once a month.

private const val MONTHS_SHOWN = 12
private const val USUAL_MONTHS = 6
/** Too few days in a month make a pace meaningless. */
private const val PACE_DAYS = 3
/** A first month logged from this day at the latest is as good as whole. */
private const val BEGUN_BY = 3
private val MONTH_YEAR = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.UK)
private val DAY_MONTH = DateTimeFormatter.ofPattern("d MMMM", Locale.UK)
private val THIRDS = listOf(1..10, 11..20, 21..31)

private val Row.date: DateKey get() = str("date").orEmpty()
internal fun share(part: Long, whole: Long): Int = if (whole > 0) (part * 100.0 / whole).roundToInt() else 0
private fun List<Row>.sum() = sumOf { it.amount }

/** Averages read better without paise. */
fun roundMoney(minor: Double): String = signlessMoney((minor / 100).roundToLong() * 100)
private fun signlessMoney(n: Long) = money(abs(n))

/** "18% more than the 30 days before". Null when neither period has anything. */
fun moneyChange(now: Long, before: Long, days: Int): String? {
    val then = "the ${if (days == 365) "year" else "$days days"} before"
    if (before <= 0) return if (now > 0) "Nothing in $then" else null
    val percent = share(abs(now - before), before)
    return if (percent == 0) "About the same as $then" else "$percent% ${if (now > before) "more" else "less"} than $then"
}

fun dayMonth(d: DateKey): String = d.date().format(DAY_MONTH)

/** One category or source. `share` is its whole percent of the period. */
class Slice(val name: String, val total: Long, val share: Int, val before: Long)

fun shareText(share: Int, total: Long): String = if (share == 0 && total > 0) "under 1%" else "$share%"

/** Money moving one way in a period, split by category or source. `key` is the field that names it. */
class Side(all: List<Row>, key: String, from: DateKey, to: DateKey) {
    private val span = daysBetween(from, to) + 1
    val rows = all.filter { it.date in from..to }
    private val rowsBefore = all.filter { it.date in from.plusDays(-span)..from.plusDays(-1) }
    val total = rows.sum()
    val before = rowsBefore.sum()
    val byDay: Map<DateKey, Long> = rows.groupBy { it.date }.toSortedMap().mapValues { (_, r) -> r.sum() }

    private val first = all.minOfOrNull { it.date }
    /** Whether the period before was logged from its start, so that the two can be compared. */
    val fair = coversBefore(first, from, span)
    private val start = maxOf(from, first ?: from)
    /** Days counted in the average: all of them, but none before the first entry ever. */
    val days = daysBetween(start, to) + 1
    val perDay = total / days
    /** Rent and the like land on a date, not by choice, so patterns by day leave them out. */
    private val chosen = rows.filter { it.str("recurringId") == null }.groupBy { it.date }.toSortedMap().mapValues { (_, r) -> r.sum() }
    val biggestDay: Pair<DateKey, Long>? = chosen.entries.maxWithOrNull(compareBy({ it.value }, { it.key }))?.toPair()
    val study by lazy { Study(if (chosen.isEmpty()) emptyList() else filled(chosen.mapValues { it.value.toDouble() }, start, to)) }

    /** Biggest first, then the ones that had something before but not now. */
    val slices: List<Slice> = run {
        val now = rows.groupBy { it.str(key).orEmpty() }.mapValues { (_, r) -> r.sum() }
        val then = rowsBefore.groupBy { it.str(key).orEmpty() }.mapValues { (_, r) -> r.sum() }
        (now.keys + then.keys).map { Slice(it, now[it] ?: 0, share(now[it] ?: 0, total), then[it] ?: 0) }
            .sortedWith(compareByDescending<Slice> { it.total }.thenByDescending { it.before }.thenBy { it.name })
    }
    private val moved = slices.filter { fair }.filter { it.before == 0L || share(abs(it.total - it.before), it.before) > 0 }
    val riser: Slice? = moved.filter { it.total > it.before }.maxByOrNull { it.total - it.before }
    val faller: Slice? = moved.filter { it.total < it.before }.maxByOrNull { it.before - it.total }
    val top: List<Row> = rows.sortedWith(compareByDescending<Row> { it.amount }.thenByDescending { it.date }.thenBy { it.id }).take(5)
}

class MonthLine(val month: String, val received: Long, val spent: Long) {
    val kept = received - spent
    /** Whole percent of income kept; null without income. */
    val rate: Int? = if (received > 0) (kept * 100.0 / received).roundToInt() else null
}

/** A source that pays about once a month. `next` is a guess from the days it came before. */
class Rhythm(val source: String, val usual: Long, val last: DateKey, val next: DateKey)

/** Where a budget is heading by the end of the month; `projected` is null in its first days. `ahead` is the part of it that repeating payments will still take. */
class BudgetPace(val category: String, val limit: Long, val spent: Long, val projected: Long?, val ahead: Long) {
    val over = spent > limit || (projected ?: 0) > limit
}

class MoneyStudy(s: Snapshot, val from: DateKey, val to: DateKey) {
    private val expenses = s.live("expenses").filter { it.date <= to }
    private val incomes = s.live("incomes").filter { it.date <= to }
    val span = daysBetween(from, to) + 1
    val spending = Side(expenses, "category", from, to)
    val income = Side(incomes, "source", from, to)
    val net = income.total - spending.total
    val savingsRate: Int? = if (income.total > 0) (net * 100.0 / income.total).roundToInt() else null

    /** The last twelve months, or fewer: from the first one with an entry to this one, still running. */
    val months: List<MonthLine> = run {
        val got = incomes.groupBy { it.date.month }.mapValues { (_, r) -> r.sum() }
        val paid = expenses.groupBy { it.date.month }.mapValues { (_, r) -> r.sum() }
        val first = (got.keys + paid.keys).minOrNull() ?: return@run emptyList()
        generateSequence(maxOf(first, plusMonths(to.month, 1 - MONTHS_SHOWN))) { plusMonths(it, 1) }.takeWhile { it <= to.month }
            .map { MonthLine(it, got[it] ?: 0, paid[it] ?: 0) }.toList()
    }
    /** Finished months, from the first with income. The one logging began in counts only when it began in its first days. */
    val finished: List<MonthLine> = run {
        val begun = (expenses + incomes).minOfOrNull { it.date }.orEmpty()
        months.filter { it.month < to.month && !(it.month == begun.month && begun.takeLast(2).toInt() > BEGUN_BY) }.dropWhile { it.received == 0L }
    }
    private val earning = finished.takeLast(USUAL_MONTHS).takeIf { it.size >= 2 }

    /** An ordinary month's income: the mean of up to six finished ones, or null with fewer than two. */
    val usualIncome: Long? = earning?.map { it.received }?.average()?.roundToLong()
    val incomeRange: Pair<Long, Long>? = earning?.let { e -> e.minOf { it.received } to e.maxOf { it.received } }
    val bestMonth: MonthLine? = finished.filter { it.received > 0 }.takeIf { it.size >= 2 }?.maxBy { it.received }

    /** Share of the period's income up to the 10th of a month, the 20th, and after it. */
    val thirds: List<Int> = THIRDS.map { d -> share(income.rows.filter { it.date.takeLast(2).toInt() in d }.sum(), income.total) }

    /** This calendar year so far, and the last one up to the same day (null unless it was logged from its first month). */
    val yearSoFar: Long = incomes.filter { it.date.take(4) == to.take(4) }.sum()
    val lastYearSoFar: Long? = (to.take(4).toInt() - 1).let { y -> incomes.filter { it.date in "$y-01-01".."$y${to.drop(4)}" }.takeIf { r -> r.any { it.date.month == "$y-01" } || incomes.any { it.date < "$y-01-01" } }?.sum() }

    val rhythms: List<Rhythm> = incomes.groupBy { it.str("source").orEmpty() }.mapNotNull { (source, rows) -> rhythm(source, rows) }.sortedBy { it.next }

    private fun rhythm(source: String, rows: List<Row>): Rhythm? {
        val recent = rows.groupBy { it.date }.toSortedMap().map { (d, r) -> d to r.sum() }.takeLast(USUAL_MONTHS)
        if (recent.size < 3 || recent.zipWithNext { a, b -> daysBetween(a.first, b.first) }.any { it !in 24..38 }) return null
        val last = recent.last().first
        val dates = recent.map { it.first.takeLast(2).toInt() }.sorted()
        // Days on both sides of a month's end have no middle, so the newest one is used.
        val day = if (dates.last() - dates.first() <= 7) dates[(dates.size - 1) / 2] else last.takeLast(2).toInt()
        val next = postingDate(plusMonths(last.month, 1), day)
        // More than ten days late: it has probably stopped.
        return if (next < to.plusDays(-10)) null else Rhythm(source, recent.map { it.second }.sorted()[recent.size / 2], last, next)
    }

    /** Active repeating payments, and what they cost each month. */
    val repeating: List<Row> = s.live("recurringExpenses").filter { it.bool("active") == true }.sortedByDescending { it.amount }
    val repeatingTotal: Long = repeating.sum()
    /** What they took in this period. */
    val repeatedSpend: Long = spending.rows.filter { it.str("recurringId") != null }.sum()

    /** This month's budgets, the fullest first. */
    val budgets: List<BudgetPace> = s.live("budgets").filter { (it.long("monthlyLimit") ?: 0) > 0 }.map { b ->
        val category = b.str("category").orEmpty()
        val mine = expenses.filter { it.date.month == to.month && it.str("category") == category }
        val spent = mine.sum()
        val limit = b.long("monthlyLimit") ?: 0
        // Rent and the like land once a month, so they are not part of the daily pace. Neither is one payment of half the limit.
        val fixed = mine.filter { it.str("recurringId") != null || it.amount * 2 >= limit }.sum()
        // Repeating payments that are still to come this month.
        val ahead = repeating.filter { it.str("category") == category && nextPosting(it, s.all("expenses").values, to)?.month == to.month }.sum()
        val day = to.takeLast(2).toInt()
        val projected = if (day < PACE_DAYS) null else fixed + ahead + ((spent - fixed).toDouble() / day * YearMonth.parse(to.month).lengthOfMonth()).roundToLong()
        BudgetPace(category, limit, spent, projected, ahead)
    }.sortedByDescending { it.spent.toDouble() / it.limit }

    /** Share of the period's income a category took. */
    fun ofIncome(slice: Slice): Int = share(slice.total, income.total)

    /** What stands out in the income, in plain words. */
    val incomeNotes: List<String> by lazy {
        buildList {
            if (income.total > 0) {
                if (income.fair && income.before > 0) moneyChange(income.total, income.before, span)?.let { add("You received ${money(income.total)}, ${it.replaceFirstChar(Char::lowercase)}.") }
                income.slices.first().let { add(if (it.total == income.total) "All of it came from ${it.name}." else if (it.share == 100) "Almost all of it came from ${it.name}." else "${it.name} brought in ${it.share}% of it.") }
            }
            if (usualIncome != null && incomeRange != null) {
                val (low, high) = incomeRange
                add(
                    if (high - low <= usualIncome / 10) "Your income is steady, about ${roundMoney(usualIncome.toDouble())} a month."
                    else "A usual month brings ${roundMoney(usualIncome.toDouble())}, anywhere from ${money(low)} to ${money(high)}.",
                )
                if (high > low) bestMonth?.let { add("Your best month was ${YearMonth.parse(it.month).format(MONTH_YEAR)}, with ${money(it.received)}.") }
            }
            if (income.rows.size >= 3) thirds.withIndex().maxBy { it.value }.takeIf { it.value >= 60 }
                ?.let { add("${it.value}% arrives ${listOf("in the first ten days of the month", "in the middle of the month", "after the 20th")[it.index]}.") }
            if (usualIncome != null && usualIncome > 0 && repeatingTotal > 0) add("Repeating payments take ${share(repeatingTotal, usualIncome)}% of a usual month.")
        }
    }

    /** What stands out in the spending, in plain words. */
    val spendingNotes: List<String> by lazy {
        buildList {
            if (spending.fair && spending.total > 0 && spending.before > 0) moneyChange(spending.total, spending.before, span)?.let { add("You spent ${money(spending.total)}, ${it.replaceFirstChar(Char::lowercase)}.") }
            spending.riser?.takeIf { it.before > 0 }?.let { add("${it.name} rose the most, by ${money(it.total - it.before)}.") }
            spending.faller?.let { add("${it.name} fell the most, by ${money(it.before - it.total)}.") }
            spending.study.best?.let { add("You spend the most on ${weekdayName(it)}s, ${roundMoney(spending.study.weekdays.getValue(it))} on average.") }
            spending.biggestDay?.takeIf { spending.byDay.size > 1 }?.let { (d, n) -> add("Your biggest day was ${dayMonth(d)}, with ${money(n)}${if (repeatedSpend > 0) " besides repeating payments" else ""}.") }
            if (repeatedSpend > 0) add("${share(repeatedSpend, spending.total)}% went on repeating payments.")
        }
    }
}
