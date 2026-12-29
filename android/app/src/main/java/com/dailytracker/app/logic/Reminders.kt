package com.dailytracker.app.logic

import com.dailytracker.app.core.*
import java.time.LocalDateTime
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

// The defaults match src/core/reminders.ts. This app sets one alarm at a time and looks again when it
// rings, so it needs no cap on how many are waiting and always goes by what has been logged by then.

private const val DAYS_AHEAD = 8L
private const val MORNING = 1
private const val EVENING = 2
const val WATER_REMINDER = 3

private val DEFAULTS = listOf(
    rowOf("id" to MORNING, "label" to "Morning check-in", "body" to "How did you sleep?", "time" to "09:00", "enabled" to false),
    rowOf("id" to EVENING, "label" to "Evening log", "body" to "Log your mood and habits", "time" to "21:00", "enabled" to false),
    rowOf(
        "id" to WATER_REMINDER, "label" to "Water", "body" to "Time for a glass of water", "time" to "09:00",
        "until" to "21:00", "everyMinutes" to 90, "enabled" to false,
    ),
)

/** The three built-in reminders, with whatever the person changed. */
fun reminderRows(s: Settings): List<Row> {
    val saved = (s.raw["reminders"] as? JsonArray).orEmpty().filterIsInstance<JsonObject>().associateBy { it.int("id") }
    return DEFAULTS.map { JsonObject(it + saved[it.int("id")].orEmpty()) }
}

fun Settings.withReminder(id: Int, vararg fields: Pair<String, Any?>): Settings =
    with("reminders" to reminderRows(this).map { if (it.int("id") == id) it.with(*fields) else it })

/** Whether anything is meant to ring, so someone should know when the phone does not allow it. */
fun wantsReminders(s: Snapshot): Boolean =
    reminderRows(s.settings).any { it.bool("enabled") == true } || s.settings.medicineReminders && medsOf(s).any { it.bool("archived") != true } ||
        habitsOf(s).any { !it.archived && it.row.str("reminderTime") != null }

/** Minutes of the day the water reminder fires: from `time` to `until`. A window cannot cross midnight. */
fun waterTimes(r: Row): List<Int> {
    val start = minutesOf(r.str("time") ?: "09:00")
    val end = maxOf(start, minutesOf(r.str("until") ?: "21:00"))
    return (start..end step maxOf(30, r.int("everyMinutes") ?: 90)).toList()
}

/** A reminder this many hours late is no longer worth showing (the phone was off). */
private const val TOO_LATE = 3L

/** What has come due since the alarm that was set for `due`, leaving out only what is too late by now. */
fun missedReminders(s: Snapshot, due: LocalDateTime, now: LocalDateTime): List<Reminder> =
    remindersFrom(s, maxOf(due, now.minusHours(TOO_LATE)).minusSeconds(1)).takeWhile { !it.at.isAfter(now) }

/** `act` is what a button on it can log, for `answer`; null when that takes more than a tap. */
class Reminder(val at: LocalDateTime, val key: String, val title: String, val body: String, val screen: String, val act: String? = null)

/** Logs what a reminder asked for. Doing it twice, or after the thing itself is gone, changes nothing more. Water always adds a glass. */
fun Edit.answer(act: String, date: DateKey) {
    val (what, id, slot) = act.split(" ") + listOf("", "")
    when (what) {
        "water" -> addWater(date, 1)
        "habit" -> if (live("habits").any { it.id == id } && logsOn(id, date).none { it.bool("done") == true }) logHabit(id, date, "done" to true, "skipped" to false)
        "med" -> if (live("medications").any { it.id == id }) slot.toIntOrNull()?.let { setTaken(id, date, it, true) }
    }
}

/** Whether asking again would be pointless: it has been logged by now, or the thing itself is gone. */
fun answered(s: Snapshot, act: String?, date: DateKey): Boolean {
    val (what, id, slot) = act.orEmpty().split(" ") + listOf("", "")
    return when (what) {
        "water" -> (s.on("waterLogs", date).firstOrNull()?.int("glasses") ?: 0) >= s.settings.waterGoal
        "habit" -> s.live("habits").none { it.id == id } || s.on("habitLogs", date).any { it.str("habitId") == id && it.bool("done") == true }
        "med" -> s.live("medications").none { it.id == id } || s.on("medLogs", date).any { it.str("medicationId") == id && it.int("slot") == slot.toIntOrNull() && it.bool("taken") == true }
        else -> false
    }
}

/** Every reminder after `from` for the coming days, soonest first, leaving out what is already logged. */
fun remindersFrom(s: Snapshot, from: LocalDateTime): List<Reminder> {
    val settings = s.settings
    val skip = settings.skipIfLogged
    val wso = settings.weekStartsOn
    val pauses = s.live("pauses")
    val habits = habitsOf(s).filter { !it.archived }
    val builtIn = reminderRows(settings).filter { it.bool("enabled") == true }.associateBy { it.int("id") }
    val out = ArrayList<Reminder>()
    for (offset in 0 until DAYS_AHEAD) {
        val day = from.toLocalDate().plusDays(offset)
        val date = day.key()
        fun add(minutes: Int, key: String, title: String, body: String, screen: String = "Today", act: String? = null) {
            val at = day.atTime(minutes / 60, minutes % 60)
            if (at > from) out += Reminder(at, key, title, body, screen, act)
        }
        fun open(h: Habit) = !h.doneOn(date) && !h.restsOn(date) && h.weekProgress(date, wso).let { (n, of) -> h.perWeek == null || n < of }

        val mood = s.on("moodLogs", date).isNotEmpty()
        val sleep = s.on("sleepLogs", date).isNotEmpty()
        val onDuty = if (pausedOn(pauses, date)) emptyList() else habits.filter { date >= it.created && date.weekday() !in it.restDays }
        builtIn[MORNING]?.takeIf { !skip || !(mood || sleep) }
            ?.let { add(minutesOf(it.str("time")!!), "morning", it.str("label")!!, it.str("body")!!, "add:Sleep") }
        builtIn[EVENING]?.takeIf { !skip || !mood || onDuty.any(::open) }
            ?.let { add(minutesOf(it.str("time")!!), "evening", it.str("label")!!, it.str("body")!!) }
        for (h in onDuty) {
            val time = h.row.str("reminderTime") ?: continue
            if (!skip || open(h)) add(minutesOf(time), "habit-${h.id}", "Time for ${h.name}", "Tap to open today", act = "habit ${h.id}".takeIf { h.target == null })
        }
        if (settings.medicineReminders) for (d in dosesFor(s, date, date, 0)) {
            if (!skip || !d.taken) add(minutesOf(d.time), "med-${d.med.id}-${d.slot}", d.med.medTitle, "Time for your dose", "Medicines", "med ${d.med.id} ${d.slot}")
        }
        val glasses = s.on("waterLogs", date).firstOrNull()?.int("glasses") ?: 0
        builtIn[WATER_REMINDER]?.takeIf { !skip || glasses < settings.waterGoal }
            ?.let { r -> waterTimes(r).forEach { add(it, "water", r.str("label")!!, r.str("body")!!, act = "water") } }
    }
    return out.sortedBy { it.at }
}

/** Whether a reminder of `day` that was put off until `due` is still worth showing. Only a dose or a habit can be logged for a day that has just ended. */
fun asksAgain(s: Snapshot, act: String?, day: DateKey, due: LocalDateTime, now: LocalDateTime): Boolean {
    val ownDay = act != null && act != "water"
    return !now.isAfter(due.plusHours(TOO_LATE)) && (ownDay || now.toLocalDate().toString() == day) && !answered(s, act, day)
}
