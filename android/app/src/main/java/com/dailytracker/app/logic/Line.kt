package com.dailytracker.app.logic

import com.dailytracker.app.core.*

// Mirrors src/core/line.ts; lines.json holds the examples both must agree on.

/**
 * Money read from a line. `amount` is in paise; `name` is a category, or a source for income.
 * Not `sure` when it could as well be a task that has a number in it, like "read chapter 5".
 */
class MoneyLine(val income: Boolean, val amount: Long, val name: String, val note: String, val date: DateKey, val sure: Boolean)

/** `money` is null when the line names no amount, or a day still to come. */
class ReadLine(val title: String, val due: DateKey, val money: MoneyLine?)

/** The names in use, and earlier entries as (name, note), newest first. */
class LineWords(val categories: List<String>, val sources: List<String>, val spent: List<Pair<String, String>>, val got: List<Pair<String, String>>)

private val DAYS = listOf("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")
// Not \d: on Android that is any script's digits, on the web only these.
private val AMOUNT = Regex("\\+?₹?([0-9][0-9,]*(?:\\.[0-9]{1,2})?)")
private val MARK_BEFORE = Regex("(₹|\\brs\\.?|\\binr)\\s*(?=[0-9])", RegexOption.IGNORE_CASE)
private val MARK_AFTER = Regex("(^|\\s)(\\+?)([0-9][0-9,.]*)\\s*(?:rs\\.?|rupees|inr)(?=\\s|$)", RegexOption.IGNORE_CASE)
private val VERBS = setOf("spent", "paid", "got", "received")
private val JOINERS = setOf("on", "for", "at", "from")
private val TIME = setOf("at", "by", "before", "after", "till", "until")
private val KEYWORDS = listOf(
    "Food" to "lunch dinner breakfast chai tea coffee snack snacks pizza burger biryani samosa juice meal swiggy zomato restaurant cafe",
    "Groceries" to "groceries grocery milk vegetables veggies fruit fruits eggs bread rice blinkit zepto bigbasket",
    "Transport" to "auto uber ola rapido cab taxi bus train metro petrol diesel fuel parking toll",
    "Bills" to "rent electricity wifi internet recharge bill gas subscription netflix spotify insurance",
    "Shopping" to "clothes shoes shirt jeans amazon flipkart myntra book books",
    "Health" to "medicine medicines doctor dentist gym pharmacy",
    "Fun" to "movie movies game games party concert",
).map { (name, words) -> name to words.split(" ").toSet() }

private fun capital(s: String) = s.replaceFirstChar { it.uppercase() }
private fun same(a: String, b: String) = a.trim().equals(b.trim(), ignoreCase = true)

private fun dayOf(word: String?, today: DateKey): DateKey? = when (word) {
    "today" -> today
    "tomorrow" -> today.plusDays(1)
    "yesterday" -> today.plusDays(-1)
    else -> DAYS.indexOf(word).takeIf { it >= 0 }?.let { today.plusDays((it - today.weekday() + 6) % 7 + 1) }
}

/** The day the words at one end of the line stand for, and the words without it. */
private fun dayIn(words: List<String>, today: DateKey): Pair<DateKey, List<String>>? {
    val low = words.map { it.lowercase() }
    fun back(n: Int) = low.getOrNull(low.size - n)
    val days = back(2)?.takeIf { back(3) == "in" && back(1) in setOf("day", "days") && it.matches(Regex("[0-9]{1,3}")) }?.toInt()
    val said = dayOf(back(1), today)
    val (date, end) = when {
        days != null -> today.plusDays(days) to words.size - 3
        back(2) == "next" && back(1) == "week" -> today.plusDays(7) to words.size - 2
        said != null -> said to words.size - if (back(2) in setOf("on", "by", "due")) 2 else 1
        else -> return dayOf(low.first(), today)?.takeIf { words.size > 1 }?.let { it to words.drop(1) }
    }
    return if (end > 0) date to words.take(end) else null
}

private fun paiseOf(word: String): Long? = AMOUNT.matchEntire(word)?.let { parseAmount(it.groupValues[1]) }

private fun moneyIn(words: List<String>, date: DateKey, known: LineWords): MoneyLine? {
    val verb = words.first().lowercase().takeIf { it in VERBS }
    val at = listOf(
        words.indexOfFirst { '₹' in it && paiseOf(it) != null },
        // "spent 1200 on iphone 15"
        if (verb != null && words.getOrNull(2)?.lowercase() in JOINERS + "to") 1 else -1,
        words.lastIndex, 0, if (verb == null) -1 else words.indexOfFirst { paiseOf(it) != null },
    ).firstOrNull { it >= 0 && paiseOf(words[it]) != null } ?: return null
    val bare = '₹' !in words[at] && verb == null && !words[at].startsWith("+")
    // "gym at 7" is a time.
    if (bare && words.getOrNull(at - 1)?.lowercase() in TIME) return null
    val income = words[at].startsWith("+") || verb == "got" || verb == "received"
    val rest = words.filterIndexed { i, _ -> i != at && !(verb != null && i == 0) }.dropWhile { it.lowercase() in JOINERS }
    val note = capital(rest.joinToString(" "))
    val names = if (income) known.sources else known.categories
    val amount = paiseOf(words[at])!!
    names.firstOrNull { same(it, note) }?.let { return MoneyLine(income, amount, it, "", date, true) }
    val low = rest.map { it.lowercase() }
    val name = (if (income) known.got else known.spent).firstOrNull { note.isNotEmpty() && same(it.second, note) }?.first
        ?: names.firstOrNull { it.lowercase() in low }
        ?: if (income) null else KEYWORDS.firstOrNull { (_, ws) -> low.any(ws::contains) }?.first
    return MoneyLine(income, amount, name ?: "Other", note, date, !bare || note.isEmpty() || (at > 0 && name != null))
}

/** Reads one typed line: "chai 20", "+500 refund", "call mum tomorrow". Null when it is blank. */
fun readLine(text: String, today: DateKey, known: LineWords): ReadLine? {
    val all = text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.ifEmpty { return null }
    val day = dayIn(all, today)
    // A task is never due on a day that has gone: there the word is part of what was typed.
    val due = day?.takeIf { it.first >= today }
    val title = capital((due?.second ?: all).joinToString(" "))
    if (day != null && day.first > today) return ReadLine(title, day.first, null)
    val words = (day?.second ?: all).joinToString(" ").replace(MARK_BEFORE, "₹").replace(MARK_AFTER, "$1$2₹$3").split(" ")
    return ReadLine(title, due?.first ?: today, moneyIn(words, day?.first ?: today, known))
}

fun lineWords(s: Snapshot): LineWords {
    fun noted(table: String, key: String) = s.live(table).filter { !it.str("note").isNullOrBlank() }.sortedByDescending { it.long("createdAt") }.map { it.str(key).orEmpty() to it.str("note").orEmpty() }
    return LineWords(categoriesOf(s), sourcesOf(s), noted("expenses", "category"), noted("incomes", "source"))
}
