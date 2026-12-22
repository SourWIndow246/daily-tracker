package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*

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

/** The groups that have tasks, in the order they are shown. */
fun groupTasks(tasks: List<Row>, today: DateKey): Map<Bucket, List<Row>> =
    tasks.groupBy { bucketOf(it, today) }.toSortedMap().mapValues { (bucket, list) ->
        if (bucket == Bucket.Done) list.sortedByDescending { it.long("doneAt") } else list.sortedWith(byUrgency)
    }

/** Done more than 30 days ago. */
fun clearable(task: Row, now: Long): Boolean = task.long("doneAt")?.let { now - it > 30 * 86_400_000L } ?: false
