package com.dailytracker.app.logic

import com.dailytracker.app.core.*

enum class Bucket { Overdue, Today, Upcoming, Someday, Done }

private fun bucketOf(t: Row, today: DateKey): Bucket {
    val due = t.str("dueDate")
    return when {
        t.long("doneAt") != null -> Bucket.Done
        due == null -> Bucket.Someday
        due < today -> Bucket.Overdue
        due == today -> Bucket.Today
        else -> Bucket.Upcoming
    }
}

private val byUrgency = compareByDescending<Row> { it.int("priority") }.thenBy { it.str("dueDate") ?: "9999" }.thenBy { it.long("createdAt") }

/** The groups that have tasks, in the order they are shown. `held` keeps a just-ticked task where it was for a moment. */
fun groupTasks(tasks: List<Row>, today: DateKey, held: Map<String, Bucket> = emptyMap()): Map<Bucket, List<Row>> =
    tasks.groupBy { held[it.id] ?: bucketOf(it, today) }.toSortedMap().mapValues { (bucket, list) ->
        if (bucket == Bucket.Done) list.sortedByDescending { it.long("doneAt") } else list.sortedWith(byUrgency)
    }

/** Done more than 30 days ago. */
fun clearable(task: Row, now: Long): Boolean = task.long("doneAt")?.let { now - it > 30 * 86_400_000L } ?: false

/** Late tasks become due today. */
fun Edit.moveToToday(late: List<Row>, today: DateKey) = late.forEach { update("tasks", it.id, "dueDate" to today) }
fun Edit.moveBack(late: List<Row>) = late.forEach { update("tasks", it.id, "dueDate" to it.str("dueDate")) }
