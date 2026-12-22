package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

private const val MINUTE = 60_000L
private const val MAX_MINUTES = 600

/**
 * The focus timer. Everything follows from timestamps, never from ticks, so a locked screen or a
 * closed app cannot make it drift. `usedMs` is the time spent before the current run.
 */
data class FocusTimer(
    val onBreak: Boolean, val taskId: String?, val title: String, val startedAt: Long,
    val durationMs: Long, val usedMs: Long, val runningSince: Long?,
) {
    private fun elapsed(now: Long) = minOf(durationMs, usedMs + if (runningSince == null) 0 else maxOf(0, now - runningSince))
    fun remaining(now: Long): Long = durationMs - elapsed(now)
    fun finished(now: Long): Boolean = remaining(now) <= 0

    /** When it will end if left running; null while paused. */
    val endsAt: Long? get() = runningSince?.let { it + durationMs - usedMs }
    fun pause(now: Long): FocusTimer = if (runningSince == null) this else copy(usedMs = elapsed(now), runningSince = null)
    fun resume(now: Long): FocusTimer = if (runningSince != null || finished(now)) this else copy(runningSince = now)
    fun addFive(): FocusTimer = copy(durationMs = minOf(MAX_MINUTES * MINUTE, durationMs + 5 * MINUTE))

    /** Whole minutes focused so far. Breaks never count. */
    fun minutes(now: Long): Int = if (onBreak) 0 else (elapsed(now) / MINUTE).toInt()

    fun save(): String = rowOf(
        "onBreak" to onBreak, "taskId" to taskId, "title" to title, "startedAt" to startedAt,
        "durationMs" to durationMs, "usedMs" to usedMs, "runningSince" to runningSince,
    ).toString()
}

fun startFocus(minutes: Int, now: Long, taskId: String? = null, title: String = "", onBreak: Boolean = false) =
    FocusTimer(onBreak, taskId, title, now, minutes.coerceIn(1, MAX_MINUTES) * MINUTE, 0, now)

/** A saved timer, or null when there is none or it makes no sense. */
fun loadFocus(text: String?): FocusTimer? = runCatching {
    val o = Json.parseToJsonElement(text.orEmpty()) as JsonObject
    FocusTimer(
        o.bool("onBreak")!!, o.str("taskId"), o.str("title").orEmpty(), o.long("startedAt")!!, o.long("durationMs")!!, o.long("usedMs")!!, o.long("runningSince"),
    ).takeIf { it.durationMs in MINUTE..MAX_MINUTES * MINUTE && it.usedMs >= 0 }
}.getOrNull()

/** "24:59", or "1:05:00" past an hour. Rounds up, so 00:00 only shows at the end. */
fun clock(ms: Long): String {
    val s = (maxOf(0, ms) + 999) / 1000
    val rest = "%02d:%02d".format(s % 3600 / 60, s % 60)
    return if (s >= 3600) "${s / 3600}:$rest" else rest
}

/** Saves a finished or stopped session on the day it began. Breaks and under a minute leave nothing. */
fun Edit.logFocus(t: FocusTimer, minutes: Int) {
    if (t.onBreak || minutes < 1) return
    create(
        "focusSessions", "date" to dateKeyOf(t.startedAt), "startedAt" to t.startedAt, "minutes" to minutes, "taskId" to t.taskId,
        "label" to if (t.taskId == null) noteOf(t.title.take(80)) else Unset,
    )
}
