package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.math.BigDecimal
import java.time.YearMonth

// Mirrors src/features/money: logic, flow.logic, recurring.logic. Amounts are always whole paise.

val DEFAULT_CATEGORIES = listOf("Food", "Groceries", "Transport", "Bills", "Shopping", "Health", "Fun", "Other")
val DEFAULT_SOURCES = listOf("Salary", "Freelance", "Refund", "Gift", "Interest", "Other")
private val COLORS = listOf("teal", "amber", "rose", "sky", "lime", "violet", "slate", "orange")
private const val MAX_AMOUNT = 1_000_000_000L
private const val MAX_CATCHUP_MONTHS = 12
private val AMOUNT = Regex("\\d+(\\.\\d{1,2})?")

/** Rupee text to paise, or null when it is not an amount above zero with at most two decimals. */
fun parseAmount(raw: String): Long? {
    val text = raw.replace(Regex("[,\\s]"), "")
    if (!text.matches(AMOUNT)) return null
    val paise = BigDecimal(text).movePointRight(2)
    return if (paise.signum() > 0 && paise <= BigDecimal(MAX_AMOUNT)) paise.toLong() else null
}

private fun decimals(minor: Long) = (minor % 100).let { if (it == 0L) "" else "." + it.toString().padStart(2, '0') }

fun amountInput(minor: Long): String = "${minor / 100}${decimals(minor)}"

/** 120000 -> "1,20,000". */
fun grouped(n: Long): String {
    val s = n.toString()
    if (s.length <= 3) return s
    return s.dropLast(3).reversed().chunked(2).joinToString(",").reversed() + "," + s.takeLast(3)
}

/** "₹1,250" when whole, "₹12.50" otherwise. For amounts of zero or more. */
fun money(minor: Long): String = "₹${grouped(minor / 100)}${decimals(minor)}"

fun signedNet(net: Long): String = if (net > 0) "+${money(net)}" else if (net < 0) "−${money(-net)}" else money(0)

fun ordinal(n: Int): String = "$n" + when {
    n % 100 in 11..13 -> "th"
    n % 10 == 1 -> "st"
    n % 10 == 2 -> "nd"
    n % 10 == 3 -> "rd"
    else -> "th"
}

fun plusMonths(month: String, n: Int): String = YearMonth.parse(month).plusMonths(n.toLong()).toString()

/** The day a recurring expense lands in a month: its day, or the last day of a shorter month. */
fun postingDate(month: String, day: Int): DateKey =
    YearMonth.parse(month).let { it.atDay(day.coerceIn(1, it.lengthOfMonth())).key() }

val DateKey.month: String get() = take(7)
val Row.amount: Long get() = long("amount") ?: 0
private val Row.day: DateKey get() = str("date").orEmpty()

enum class BudgetState { Ok, Near, Over }

class BudgetLine(val category: String, val limit: Long, val spent: Long) {
    val state = if (spent > limit) BudgetState.Over else if (spent > 0 && spent * 100 >= limit * 80) BudgetState.Near else BudgetState.Ok
}

/** One day of entries, newest first. `running` is the net of this day and every earlier one listed. */
class MoneyDay(val date: DateKey, val entries: List<Row>, val net: Long, val running: Long)

/** An income has a source; an expense has a category. */
val Row.isIncome: Boolean get() = str("source") != null

private fun ledger(rows: List<Row>): List<MoneyDay> {
    var running = 0L
    return rows.groupBy { it.day }.toSortedMap().map { (date, entries) ->
        val net = entries.sumOf { if (it.isIncome) it.amount else -it.amount }
        running += net
        MoneyDay(date, entries.sortedByDescending { it.long("createdAt") }, net, running)
    }.reversed()
}

class MoneyMonth(s: Snapshot, val month: String) {
    private val expenses = s.live("expenses").filter { it.day.month == month }
    private val incomes = s.live("incomes").filter { it.day.month == month }
    val spent = expenses.sumOf { it.amount }
    val received = incomes.sumOf { it.amount }
    val net = received - spent
    val budgets: List<BudgetLine> = s.live("budgets").map { b ->
        val category = b.str("category").orEmpty()
        BudgetLine(category, b.long("monthlyLimit") ?: 0, expenses.filter { it.str("category") == category }.sumOf { it.amount })
    }
    val spending = ledger(expenses)
    val income = ledger(incomes)
    val flow = ledger(expenses + incomes)
}

fun categoriesOf(s: Snapshot): List<String> =
    (DEFAULT_CATEGORIES + (s.live("expenses") + s.live("budgets")).mapNotNull { it.str("category") }).distinct()

fun sourcesOf(s: Snapshot): List<String> = (DEFAULT_SOURCES + s.live("incomes").mapNotNull { it.str("source") }).distinct()

/** The same colour the web app gives a category: the usual ones in order, others by their letters. */
fun colorOfCategory(name: String): String {
    val key = name.trim().lowercase()
    val i = DEFAULT_CATEGORIES.indexOfFirst { it.lowercase() == key }
    if (i >= 0) return COLORS[i % COLORS.size]
    return COLORS[key.fold(0) { h, ch -> h * 31 + ch.code }.toUInt().mod(COLORS.size.toUInt()).toInt()]
}

// Recurring

/** Months that already have an expense from this recurring one. Deleted ones count, so they stay deleted. */
private fun postedMonths(r: Row, expenses: Collection<Row>): Set<String> =
    expenses.filter { it.str("recurringId") == r.id }.map { it.day.month }.toSet()

fun nextPosting(r: Row, expenses: Collection<Row>, today: DateKey): DateKey? {
    if (r.bool("active") != true) return null
    val posted = postedMonths(r, expenses)
    val first = maxOf(today.month, r.str("startMonth").orEmpty())
    return (0..13).map { plusMonths(first, it) }.filter { it !in posted }
        .map { postingDate(it, r.int("dayOfMonth") ?: 1) }.firstOrNull { it >= today }
}

/** The first month added when older ones were left out by the twelve-month cap, else null. */
fun cappedBefore(r: Row, expenses: Collection<Row>, today: DateKey): String? {
    val earliest = plusMonths(today.month, -MAX_CATCHUP_MONTHS)
    return earliest.takeIf { r.str("startMonth").orEmpty() < it && postedMonths(r, expenses).none { m -> m < earliest } }
}

/**
 * Adds every recurring expense whose day has arrived and retires doubles made by two devices.
 * Running it again changes nothing. Returns how many were added.
 */
fun Edit.postRecurring(today: DateKey): Int {
    val linked = all("expenses").values.filter { it.str("recurringId") != null }
    linked.groupBy { it.str("recurringId") to it.day.month }.values.filter { it.size > 1 }.forEach { month ->
        val (kept, gone) = month.partition { it.live }
        val deleted = gone.minOfOrNull { it.long("deletedAt") ?: Long.MAX_VALUE } ?: Long.MAX_VALUE
        // Made after the month was deleted: another device posted it before it had heard of that.
        val (again, twins) = kept.partition { (it.long("createdAt") ?: 0) > deleted }
        (again + twins.sortedWith(compareBy<Row> { it.long("createdAt") }.thenBy { it.id }).drop(1)).forEach { remove("expenses", it.id) }
    }
    var added = 0
    for (r in live("recurringExpenses")) {
        if (r.bool("active") != true) continue
        val posted = postedMonths(r, linked)
        var month = listOfNotNull(
            r.str("startMonth"), posted.maxOrNull()?.let { plusMonths(it, 1) }, plusMonths(today.month, -MAX_CATCHUP_MONTHS),
        ).max()
        while (month <= today.month) {
            val date = postingDate(month, r.int("dayOfMonth") ?: 1)
            if (date <= today) {
                create(
                    "expenses", "date" to date, "amount" to r.amount, "category" to r.str("category"),
                    "note" to (r.str("note")?.ifEmpty { null } ?: Unset), "recurringId" to r.id,
                )
                added++
            }
            month = plusMonths(month, 1)
        }
    }
    return added
}

/** Pauses it, or starts it again from this month: the months it was paused stay empty. */
fun Edit.setRecurring(r: Row, on: Boolean, today: DateKey) {
    if (on) update("recurringExpenses", r.id, "active" to true, "startMonth" to maxOf(today.month, r.str("startMonth").orEmpty()))
    else update("recurringExpenses", r.id, "active" to false)
}

fun noteOf(text: String): Any = text.trim().ifEmpty { Unset }

fun Edit.addExpense(date: DateKey, amount: Long, category: String, note: String, repeat: Boolean): Row {
    val same = arrayOf("amount" to amount, "category" to category, "note" to noteOf(note))
    val r = if (!repeat) null else create(
        "recurringExpenses", *same, "dayOfMonth" to date.takeLast(2).toInt(), "startMonth" to date.month, "active" to true,
    )
    return create("expenses", "date" to date, *same, "recurringId" to (r?.id ?: Unset))
}

/** Null clears a category's limit. */
fun Edit.saveBudgets(limits: Map<String, Long?>) {
    for ((category, limit) in limits) {
        val old = live("budgets").filter { it.str("category") == category }
        when {
            limit == null -> old.forEach { remove("budgets", it.id) }
            old.isEmpty() -> create("budgets", "category" to category, "monthlyLimit" to limit)
            else -> old.filter { it.long("monthlyLimit") != limit }.forEach { update("budgets", it.id, "monthlyLimit" to limit) }
        }
    }
}

/** What is left of a limit for each day still to come this month, today included; whole rupees. */
fun leftPerDay(limit: Long, spent: Long, today: DateKey): Long {
    val date = today.date()
    return ((limit - spent).coerceAtLeast(0) / (date.lengthOfMonth() - date.dayOfMonth + 1) / 100) * 100
}

class UsualExpense(val amount: Long, val category: String, val note: String)

/** What is spent again and again: the same note (or category) and amount twice or more in 60 days. */
fun usualExpenses(s: Snapshot, today: DateKey, max: Int = 4): List<UsualExpense> =
    s.live("expenses").filter { it.day in today.plusDays(-60)..today && it.str("recurringId") == null }
        .groupBy { Triple(it.str("category"), it.str("note").orEmpty().trim().lowercase(), it.amount) }.values.filter { it.size > 1 }
        .sortedWith(compareByDescending<List<Row>> { it.size }.thenByDescending { l -> l.maxOf { it.long("createdAt") ?: 0 } }).take(max)
        .map { l -> l.first().let { UsualExpense(it.amount, it.str("category").orEmpty(), it.str("note").orEmpty().trim()) } }
