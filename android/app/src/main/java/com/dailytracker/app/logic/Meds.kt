package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// Mirrors src/features/meds. A log's slot is the index of its time in the medicine's `times`.

const val MAX_MED_TIMES = 6
/** The day each time of a medicine was added, for those added later than the medicine. Kept on this phone. */
private const val TIMES_ADDED = "medTimesAdded"
private val TIME_IDEAS = listOf("09:00", "13:00", "18:00", "21:00", "07:00", "15:00")

val Row.times: List<String> get() = (this["times"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }
fun minutesOf(time: String): Int = time.substringBefore(':').toInt() * 60 + time.substringAfter(':').toInt()

/** "Vitamin D · 1000 IU", or just the name. */
val Row.medTitle: String get() = listOfNotNull(str("name"), str("dose")?.trim()?.ifEmpty { null }).joinToString(" · ")

fun medsOf(s: Snapshot): List<Row> = s.live("medications").sortedWith(compareBy({ it.num("order") }, { it.id }))

class Dose(val med: Row, val slot: Int, val time: String, val taken: Boolean, val overdue: Boolean)

/** One day of a medicine's strip. `due` counts doses whose time has passed, and any taken early. */
class MedDay(val date: DateKey, val taken: Int, val due: Int)

private fun passed(time: String, date: DateKey, today: DateKey, now: Int) = date < today || (date == today && minutesOf(time) < now)

/** Every dose for a day, earliest first. None before the medicine was added. */
fun dosesFor(s: Snapshot, date: DateKey, today: DateKey, nowMinutes: Int): List<Dose> {
    val logs = s.on("medLogs", date).filter { it.bool("taken") == true }.groupBy { it.str("medicationId") }
    return medsOf(s).filter { it.bool("archived") != true && date >= dateKeyOf(it.long("createdAt") ?: 0) }.flatMap { m ->
        val taken = logs[m.id].orEmpty().mapNotNull { it.int("slot") }.toSet()
        m.times.mapIndexed { i, t -> Dose(m, i, t, i in taken, i !in taken && passed(t, date, today, nowMinutes)) }
    }.sortedBy { minutesOf(it.time) }
}

/** The one to offer: the latest open dose whose time has come, give or take an hour, or else the first still open. */
fun nextDose(doses: List<Dose>, nowMinutes: Int): Dose? =
    doses.filter { !it.taken }.let { open -> open.lastOrNull { minutesOf(it.time) <= nowMinutes + 60 } ?: open.firstOrNull() }

/** A time added later was not due before: the day it was added, by time. */
fun timesAdded(s: Snapshot, med: Row): JsonObject = (s.meta[TIMES_ADDED] as? JsonObject)?.get(med.id) as? JsonObject ?: rowOf()

/** The last 30 days, oldest first. */
fun medStrip(s: Snapshot, med: Row, today: DateKey, nowMinutes: Int): List<MedDay> {
    val since = dateKeyOf(med.long("createdAt") ?: 0)
    val added = timesAdded(s, med)
    val logs = s.live("medLogs").filter { it.str("medicationId") == med.id && it.bool("taken") == true }.groupBy { it.str("date") }
    return (29 downTo 0).map { today.plusDays(-it) }.map { date ->
        if (date < since) return@map MedDay(date, 0, 0)
        val taken = logs[date].orEmpty().mapNotNull { it.int("slot") }.toSet()
        val slots = med.times.withIndex()
        MedDay(date, slots.count { it.index in taken }, slots.count { (i, t) -> i in taken || date >= (added.str(t) ?: since) && passed(t, date, today, nowMinutes) })
    }
}

fun nextTimeIdea(used: List<String>): String = TIME_IDEAS.firstOrNull { it !in used } ?: "12:00"

fun Edit.setTaken(medId: String, date: DateKey, slot: Int, taken: Boolean) {
    val logs = live("medLogs").filter { it.str("medicationId") == medId && it.str("date") == date && it.int("slot") == slot }
    if (logs.isEmpty()) { if (taken) create("medLogs", "medicationId" to medId, "date" to date, "slot" to slot, "taken" to true) }
    else logs.forEach { update("medLogs", it.id, "taken" to taken) }
}

/**
 * Adds or changes a medicine. When its times change, logs follow their time of day, and with the
 * same number of times an edited time keeps the logs of the one it replaced. A log whose time is
 * gone is kept but no longer counts for another dose.
 */
fun Edit.saveMed(id: String?, name: String, dose: String, times: List<String>, note: String) {
    val next = times.distinct().sorted().take(MAX_MED_TIMES)
    val fields = arrayOf("name" to name.trim(), "dose" to noteOf(dose), "times" to next, "note" to noteOf(note))
    if (id == null) {
        create("medications", *fields, "archived" to false, "order" to nextOrder(live("medications")))
        return
    }
    val before = get("medications", id)?.times.orEmpty()
    update("medications", id, *fields)
    if (before == next) return
    val moved = before.indices.associateWith { next.indexOf(before[it]) }.filterValues { it >= 0 }.toMutableMap()
    if (before.size == next.size) {
        val free = next.indices.filter { it !in moved.values }.iterator()
        for (slot in before.indices) if (slot !in moved && free.hasNext()) moved[slot] = free.next()
    }
    val all = meta(TIMES_ADDED) as? JsonObject ?: rowOf()
    val had = all[id] as? JsonObject ?: rowOf()
    val origin = moved.entries.associate { (from, to) -> to to before[from] }
    val has = next.withIndex().mapNotNull { (i, time) -> (origin[i].let { if (it == null) dateKeyOf(now) else had.str(it) })?.let { time to it } }
    setMeta(TIMES_ADDED, all.with(id to rowOf(*has.toTypedArray())))
    for (log in live("medLogs").filter { it.str("medicationId") == id }) {
        val slot = log.int("slot") ?: continue
        val to = moved[slot]
        if (to == null) { if (log.bool("taken") == true && slot < next.size) update("medLogs", log.id, "taken" to false) }
        else if (to != slot) update("medLogs", log.id, "slot" to to)
    }
}
