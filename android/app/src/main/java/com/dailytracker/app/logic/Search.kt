package com.dailytracker.app.logic

import com.dailytracker.app.core.*

// Mirrors src/features/search.

/** The most that is listed at once. */
const val MAX_HITS = 100

class Hit(val table: String, val row: Row) {
    /** A task counts for the day it is due. */
    val day: DateKey get() = row.str(if (table == "tasks") "dueDate" else "date").orEmpty()

    /** All that can be found in it. */
    internal val text: String get() = when (table) {
        "tasks" -> row.str("title").orEmpty()
        "expenses", "incomes" -> "${row.str("category") ?: row.str("source")} ${row.str("note").orEmpty()} ₹${amountInput(row.amount)} ${money(row.amount)}"
        "journal" -> row.str("body").orEmpty()
        "workouts" -> "${row.str("type")} ${row.str("note").orEmpty()}"
        else -> row.str("note").orEmpty()
    }
}

val SEARCHED = listOf("tasks", "expenses", "incomes", "journal", "workouts", "moodLogs")

private fun wordsOf(query: String) = query.lowercase().split(Regex("\\s+")).filter { it.isNotEmpty() }

/** Rows that contain every word typed, newest first; tasks without a date come last. */
fun search(s: Snapshot, query: String): List<Hit> {
    val words = wordsOf(query).ifEmpty { return emptyList() }
    return SEARCHED.flatMap { t -> s.live(t).map { Hit(t, it) } }
        .filter { h -> h.text.lowercase().let { text -> words.all { it in text } } }
        .sortedWith(compareByDescending<Hit> { it.day }.thenByDescending { it.row.long("createdAt") })
}

/** The part of a long text around the first word found, so the match can be seen. */
fun snippet(text: String, query: String, around: Int = 60): String {
    val plain = text.replace(Regex("\\s+"), " ").trim()
    val at = plain.lowercase().indexOf(wordsOf(query).firstOrNull().orEmpty()).coerceAtLeast(0)
    val from = if (at <= around) 0 else plain.indexOf(' ', at - around) + 1
    val to = from + around * 3
    return (if (from > 0) "… " else "") + plain.substring(from, minOf(to, plain.length)) + if (to < plain.length) " …" else ""
}
