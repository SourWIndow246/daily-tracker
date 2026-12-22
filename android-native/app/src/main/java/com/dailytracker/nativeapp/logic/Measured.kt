package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.*
import java.time.Instant
import java.time.ZoneOffset

// What the phone's step counter and Health Connect may write. Mirrors src/features/healthConnect
// and src/features/steps: nothing typed by hand is ever changed.

private const val MOST_STEPS = 200_000
private const val SHORTEST_NIGHT = 30 * 60_000L
private const val PHONE = "phone-sensor"
private const val HEALTH = "health-connect"

/** A recorded sleep, with the clock offset it was recorded in. */
class SleepSession(val startMs: Long, val endMs: Long, val startOffsetSec: Int, val endOffsetSec: Int, val awakeMs: Long)
class WeighIn(val timeMs: Long, val offsetSec: Int, val kg: Double)

private fun local(ms: Long, offsetSec: Int): Pair<DateKey, String> =
    Instant.ofEpochMilli(ms).atOffset(ZoneOffset.ofTotalSeconds(offsetSec)).let { it.toLocalDate().key() to it.toLocalTime().toString().take(5) }

/** Steps since the last reading. The counter starts again from zero when the phone restarts. */
fun countedSteps(before: Int?, now: Int): Int = if (before == null || now < before) 0 else now - before

/**
 * The phone and a watch may both count the same walk, so the higher number of the two is shown,
 * never their sum. The phone's own count is kept beside it in case the other is corrected down.
 */
fun Edit.addSteps(date: DateKey, steps: Int, fromPhone: Boolean) {
    if (steps !in 1..MOST_STEPS) return
    val old = live("stepLogs").firstOrNull { it.str("date") == date }
    val source = old?.str("source")
    if (old != null && source != PHONE && source != HEALTH) return
    val oldPhone = if (source == PHONE) old.int("steps") else old?.int("phoneSensorSteps")
    val phone = if (fromPhone) maxOf(oldPhone ?: 0, steps) else oldPhone
    val health = if (!fromPhone) steps else if (source == HEALTH) old.int("steps") else null
    val byHealth = health != null && (phone == null || health >= phone)
    val total = if (byHealth) health else phone
    val beside = if (byHealth) phone else null
    val from = if (byHealth) HEALTH else PHONE
    if (source == from && old.int("steps") == total && old.int("phoneSensorSteps") == beside) return
    upsertForDate("stepLogs", date, "steps" to total, "source" to from, "phoneSensorSteps" to (beside ?: Unset))
}

/** One night per day you woke up: the longest sleep that ended then, without the time spent awake. */
fun Edit.addNights(sessions: List<SleepSession>, from: DateKey, to: DateKey) {
    sessions.filter { it.endMs > it.startMs && it.endMs - it.startMs - it.awakeMs >= SHORTEST_NIGHT }
        .groupBy { local(it.endMs, it.endOffsetSec).first }.filterKeys { it in from..to }
        .forEach { (date, day) ->
            val s = day.maxBy { it.endMs - it.startMs - it.awakeMs }
            val hours = minOf(24.0, Math.round((s.endMs - s.startMs - s.awakeMs) / 36_000.0) / 100.0)
            val old = live("sleepLogs").firstOrNull { it.str("date") == date }
            if (old != null && old.str("source") != HEALTH) return@forEach
            val bed = local(s.startMs, s.startOffsetSec).second
            val wake = local(s.endMs, s.endOffsetSec).second
            if (old != null && old.str("bedTime") == bed && old.str("wakeTime") == wake && old.num("hours") == hours) return@forEach
            // Health Connect has no quality: a new night starts in the middle, and yours is kept.
            upsertForDate("sleepLogs", date, "bedTime" to bed, "wakeTime" to wake, "hours" to hours, "quality" to (old?.int("quality") ?: 3), "source" to HEALTH)
        }
}

/** Adds weigh-ins that are not here yet. */
fun Edit.addWeighIns(records: List<WeighIn>) {
    fun kg(v: Double) = Math.round(v * 100) / 100.0
    // Deleted ones count too, so what you removed does not come back.
    val have = all("weightLogs").values.map { Triple(it.str("date"), it.str("time"), kg(it.num("weightKg") ?: 0.0)) }.toMutableSet()
    for (r in records) {
        val (date, time) = local(r.timeMs, r.offsetSec)
        val kg = kg(r.kg)
        if (kg !in 1.0..1000.0 || !have.add(Triple(date, time, kg))) continue
        create("weightLogs", "date" to date, "time" to time, "weightKg" to kg, "source" to HEALTH)
    }
}
