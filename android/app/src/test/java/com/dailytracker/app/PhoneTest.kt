package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.LocalDateTime
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Rules behind reminders and the app lock. */
class PhoneTest {
    private val store = Store(MemoryPersistence()) { at("2026-12-01") }
    private val snap get() = store.snapshot.value!!
    private suspend fun add(table: String, vararg f: Pair<String, Any?>): Row = store.edit { create(table, *f) }
    private suspend fun on(id: Int, vararg f: Pair<String, Any?>) = store.edit { setSettings(settings.withReminder(id, "enabled" to true, *f)) }

    /** What fires on DAY after a given time. */
    private fun today(from: String = "06:00") =
        remindersFrom(snap, LocalDateTime.parse("${DAY}T$from")).filter { it.at.toLocalDate().key() == DAY }.map { "${it.at.toLocalTime()} ${it.title}" }
    private suspend fun habit(vararg f: Pair<String, Any?>) =
        add("habits", "name" to "Read", "icon" to "Sun", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0, "reminderTime" to "20:00", *f)

    @Test fun `nothing is on to begin with`() = runBlocking {
        store.open()
        assertTrue(today().isEmpty())
        assertEquals(3, reminderRows(snap.settings).size)
    }

    @Test fun `a check-in fires daily, and only later than now`() = runBlocking {
        on(1)
        assertEquals(listOf("09:00 Morning check-in"), today())
        assertTrue(today("09:00").isEmpty())
        assertEquals("the next days are planned too", 7, remindersFrom(snap, LocalDateTime.parse("${DAY}T10:00")).size)
    }

    @Test fun `what is already logged stays quiet`() = runBlocking {
        on(1); on(2)
        val h = habit("reminderTime" to Unset)
        add("moodLogs", "date" to DAY, "mood" to 4, "energy" to 3, "tags" to emptyList<String>())
        assertEquals("habit still open", listOf("21:00 Evening log"), today())
        add("habitLogs", "habitId" to h.id, "date" to DAY, "done" to true)
        assertTrue(today().isEmpty())
        store.edit { setSettings(settings.with("skipIfLogged" to false)) }
        assertEquals(2, today().size)
    }

    @Test fun `habits are quiet on rest days, in a pause and once done`() = runBlocking {
        val h = habit()
        assertEquals(listOf("20:00 Time for Read"), today())
        store.edit { update("habits", h.id, "restDays" to listOf(2)) }
        assertTrue("Tuesday off", today().isEmpty())
        store.edit { update("habits", h.id, "restDays" to emptyList<Int>()) }
        val p = add("pauses", "from" to DAY, "until" to null)
        assertTrue(today().isEmpty())
        store.edit { remove("pauses", p.id) }
        add("habitLogs", "habitId" to h.id, "date" to DAY, "done" to true)
        assertTrue(today().isEmpty())
    }

    @Test fun `a weekly habit stops once the week is met`() = runBlocking {
        val h = habit("schedule" to rowOf("kind" to "weekly", "timesPerWeek" to 1))
        assertEquals(1, today().size)
        add("habitLogs", "habitId" to h.id, "date" to "2026-12-21", "done" to true)
        assertTrue(today().isEmpty())
    }

    @Test fun `each dose reminds until it is taken`() = runBlocking {
        store.edit { saveMed(null, "Iron", "5 mg", listOf("09:00", "21:00"), "") }
        assertEquals(listOf("09:00 Iron · 5 mg", "21:00 Iron · 5 mg"), today())
        store.edit { setTaken(live("medications").single().id, DAY, 0, true) }
        assertEquals(listOf("21:00 Iron · 5 mg"), today())
        store.edit { setSettings(settings.with("medicineReminders" to false)) }
        assertTrue(today().isEmpty())
    }

    @Test fun `water repeats through its window until the goal is met`() = runBlocking {
        on(3, "time" to "09:00", "until" to "12:00", "everyMinutes" to 90)
        assertEquals(listOf("09:00 Water", "10:30 Water", "12:00 Water"), today())
        add("waterLogs", "date" to DAY, "glasses" to 8)
        assertTrue(today().isEmpty())
    }

    @Test fun `odd water windows still make sense`() {
        assertEquals(listOf(540), waterTimes(rowOf("time" to "09:00", "until" to "08:00", "everyMinutes" to 90)))
        assertEquals("never more often than every half hour", 3, waterTimes(rowOf("time" to "09:00", "until" to "10:00", "everyMinutes" to 1)).size)
        assertEquals(9, waterTimes(rowOf("time" to "09:00")).size)
    }

    @Test fun `after hours without power, only the last three hours are shown`() = runBlocking {
        on(1, "time" to "08:00")
        store.edit { saveMed(null, "Iron", "", listOf("12:00"), "") }
        fun missed(due: String, now: String) = missedReminders(snap, LocalDateTime.parse("${DAY}T$due"), LocalDateTime.parse("${DAY}T$now")).map { it.title }
        assertEquals(listOf("Iron"), missed("08:00", "12:10"))
        assertEquals(listOf("Morning check-in"), missed("08:00", "08:05"))
        assertTrue(missed("12:00", "15:30").isEmpty())
    }

    @Test fun `what was turned off for Health Connect stays off`() {
        fun set(h: Any?) = Settings.from(rowOf("healthConnect" to h))
        assertTrue("never asked: the phone's own permission decides", Settings.from(null).readsHealth("Sleep"))
        val some = set(rowOf("enabled" to true, "steps" to true, "sleep" to false, "weight" to true, "lastSyncAt" to 5))
        assertTrue(some.readsHealth("Steps")); assertFalse(some.readsHealth("Sleep"))
        assertFalse(set(rowOf("enabled" to false, "steps" to true)).readsHealth("Steps"))
        val now = some.withHealth("sleep" to true)
        assertTrue(now.readsHealth("Sleep"))
        assertEquals("the rest is kept", 5L, (now.raw["healthConnect"] as kotlinx.serialization.json.JsonObject).long("lastSyncAt"))
    }

    // App lock

    @Test fun `only the right PIN opens it`() {
        val lock = newLock("1234")
        assertTrue(pinMatches("1234", lock)); assertFalse(pinMatches("1235", lock)); assertFalse(pinMatches("", lock))
        assertNotEquals("salted", lock.str("hash"), newLock("1234").str("hash"))
        assertFalse("damaged record", pinMatches("1234", lock.with("hash" to "%%")))
    }

    @Test fun `PINs are four to six digits`() {
        for (bad in listOf("123", "1234567", "12a4", "")) assertTrue(bad, runCatching { newLock(bad) }.exceptionOrNull() is IllegalArgumentException)
    }

    @Test fun `a PIN set by the web app opens it here`() {
        val web = rowOf("salt" to "AAECAwQFBgcICQoLDA0ODw==", "hash" to "MfyWfJexqlndtCCLSOIl5XtAuDTY6Y5KOg9JfUuRysM=", "iterations" to 210_000)
        assertTrue(pinMatches("4821", web))
    }

    @Test fun `every fifth wrong try waits longer, up to fifteen minutes`() {
        var lock = rowOf("failed" to 0, "lockedUntil" to 0)
        repeat(4) { lock = wrongPin(lock, 1000) }
        assertEquals(0L, lockWait(lock, 1000))
        lock = wrongPin(lock, 1000)
        assertEquals(30_000L, lockWait(lock, 1000))
        repeat(5) { lock = wrongPin(lock, 1000) }
        assertEquals(60_000L, lockWait(lock, 1000))
        repeat(60) { lock = wrongPin(lock, 1000) }
        assertEquals(900_000L, lockWait(lock, 1000))
        assertEquals("a clock wound back cannot lengthen it", 900_000L, lockWait(lock, -999_999_999))
    }

    @Test fun `it locks after the chosen time away`() {
        assertTrue(lockDue(0, 1000, 1000))
        assertFalse(lockDue(1, 0, 59_999)); assertTrue(lockDue(1, 0, 60_000))
        assertTrue("clock moved back", lockDue(5, 1000, 0))
    }
}
