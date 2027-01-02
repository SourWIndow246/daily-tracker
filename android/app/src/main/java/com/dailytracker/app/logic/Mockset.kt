package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.util.UUID
import kotlinx.serialization.json.JsonObject

// Tests and exam dates from Mockset, the exam practice app, when it shares them.

/** A finished test there is a focus session here. */
data class DoneTest(val id: String, val startedAt: Long, val minutes: Int, val label: String)
data class ExamDay(val id: String, val title: String, val date: DateKey)

/** What each exam looked like when last read, so a change there is told apart from a change made here. */
private const val SEEN = "mockset.exams"

/** The same test gives the same row on every phone, so nothing is ever added twice. */
private fun rowId(kind: String, id: String): String = UUID.nameUUIDFromBytes("mockset:$kind:$id".toByteArray()).toString()
private fun ExamDay.sign() = "$date $title"

/**
 * Adds what is new. A row the person has deleted or changed here stays that way; a task follows its
 * exam only when the exam itself changes. True when anything was written.
 */
fun Edit.addFromMockset(tests: List<DoneTest>, exams: List<ExamDay>, today: DateKey): Boolean {
    var wrote = false
    for (t in tests) {
        val id = rowId("test", t.id)
        if (get("focusSessions", id) != null || t.startedAt < 0 || t.minutes < 1) continue
        createAs(
            "focusSessions", id, "date" to dateKeyOf(t.startedAt), "startedAt" to t.startedAt,
            "minutes" to t.minutes.coerceAtMost(600), "taskId" to null, "label" to t.label.trim().take(80),
        )
        wrote = true
    }

    val seen = (meta(SEEN) as? JsonObject) ?: rowOf()
    // A date that makes no sense is left out rather than stopping the rest.
    val good = exams.filter { e -> e.title.isNotBlank() && runCatching { e.date.date().key() == e.date }.getOrDefault(false) }
    for (e in good) {
        val id = rowId("exam", e.id)
        val row = get("tasks", id)
        val title = e.title.trim().take(200)
        when {
            // An exam that is already over is no longer something to do.
            row == null -> if (e.date >= today) createAs("tasks", id, "title" to title, "dueDate" to e.date, "priority" to 3, "doneAt" to null) else continue
            row.open && seen.str(e.id).let { it != null && it != e.sign() } -> update("tasks", id, "title" to title, "dueDate" to e.date)
            else -> continue
        }
        wrote = true
    }
    // Taken off the list in Mockset before its day came.
    for (gone in seen.keys - exams.map { it.id }.toSet()) {
        val row = get("tasks", rowId("exam", gone)) ?: continue
        if (row.open && (row.str("dueDate") ?: today) >= today) { remove("tasks", row.id); wrote = true }
    }
    val now = JsonObject(good.associate { it.id to json(it.sign()) })
    if (now != seen) setMeta(SEEN, now)
    return wrote
}

private val Row.open get() = live && long("doneAt") == null
