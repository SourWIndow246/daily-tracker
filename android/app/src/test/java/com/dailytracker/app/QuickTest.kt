package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import com.dailytracker.app.ui.keptOf
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** What the short ways of logging write. */
class QuickTest {
    private var now = at("2026-12-01")
    private val store = Store(MemoryPersistence()) { now }
    private val snap get() = store.snapshot.value!!
    private val mood get() = snap.on("moodLogs", DAY).single().let { it.int("mood") to it.int("energy") }

    @Test fun `one tap logs a mood, and energy can follow`() = runBlocking {
        store.edit { saveMood(DAY, 4, null) }
        assertEquals("steady until said otherwise", 4 to 3, mood)
        assertEquals(emptyList<String>(), snap.on("moodLogs", DAY).single().tags)
        store.edit { saveMood(DAY, 4, 5) }
        store.edit { saveMood(DAY, 2, null) }
        assertEquals("a new mood keeps the energy that was set", 2 to 5, mood)
    }

    @Test fun `a mood tap keeps the tags`() = runBlocking {
        store.edit { upsertForDate("moodLogs", DAY, "mood" to 3, "energy" to 2, "tags" to listOf("Work")) }
        store.edit { saveMood(DAY, 5, null) }
        assertEquals(listOf("Work"), snap.on("moodLogs", DAY).single().tags)
        assertEquals(5 to 2, mood)
    }

    @Test fun `the dose offered is the one whose time has come`() = runBlocking {
        store.edit { saveMed(null, "D", "", listOf("08:00", "21:00"), "") }
        val id = snap.live("medications").single().id
        fun offered(hour: Int) = nextDose(dosesFor(snap, DAY, DAY, 0), hour * 60)?.time
        assertEquals("the missed morning one is not ticked for the evening", "21:00", offered(21))
        assertEquals("21:00", offered(20))
        assertEquals("the evening one is hours away", "08:00", offered(15))
        assertEquals("nothing is due yet, so the first", "08:00", offered(5))
        store.edit { setTaken(id, DAY, 1, true) }
        assertEquals("08:00", offered(22))
        store.edit { setTaken(id, DAY, 0, true) }
        assertNull(offered(22))
    }

    @Test fun `a new night starts from the times of the last one`() = runBlocking {
        store.open()
        assertEquals("23:00" to "07:00", Day(snap, DAY).lastNight)
        store.edit {
            create("sleepLogs", "date" to "2026-12-18", "bedTime" to "22:00", "wakeTime" to "06:00", "hours" to 8, "quality" to 3)
            create("sleepLogs", "date" to "2026-12-20", "bedTime" to "00:30", "wakeTime" to "06:30", "hours" to 6, "quality" to 3)
            create("sleepLogs", "date" to DAY, "bedTime" to "01:00", "wakeTime" to "09:00", "hours" to 8, "quality" to 3)
        }
        assertEquals("00:30" to "06:30", Day(snap, DAY).lastNight)
        assertEquals("22:00" to "06:00", Day(snap, "2026-12-19").lastNight)
    }

    @Test fun `asking how you slept opens the night, not the top of Today`() = runBlocking {
        store.open()
        store.edit { setSettings(settings.withReminder(1, "enabled" to true).withReminder(2, "enabled" to true)) }
        val rings = remindersFrom(snap, java.time.LocalDateTime.parse("2026-12-22T00:00")).associate { it.key to it.screen }
        assertEquals("add:Sleep", rings["morning"])
        assertEquals("Today", rings["evening"])
    }

    @Test fun `resuming a repeating expense leaves the paused months empty`() = runBlocking {
        val r = store.edit { create("recurringExpenses", "amount" to 500_00, "category" to "Bills", "dayOfMonth" to 5, "startMonth" to "2026-08", "active" to true) }
        store.edit { postRecurring("2026-09-10") }
        store.edit { setRecurring(live("recurringExpenses").single(), false, "2026-09-12") }
        assertEquals(0, store.edit { postRecurring(DAY) })
        store.edit { setRecurring(live("recurringExpenses").single(), true, DAY) }
        store.edit { postRecurring(DAY) }
        assertEquals(listOf("2026-08-05", "2026-09-05", "2026-12-05"), snap.live("expenses").map { it.str("date") }.sortedBy { it })
        // One that has not begun yet still begins when it was meant to.
        store.edit { update("recurringExpenses", r.id, "startMonth" to "2027-03", "active" to false) }
        store.edit { setRecurring(live("recurringExpenses").single(), true, DAY) }
        assertEquals("2027-03", snap.live("recurringExpenses").single().str("startMonth"))
    }

    @Test fun `a field keeps what fits of a paste and never cuts what was there`() {
        assertEquals("abc", keptOf("ab", "abc", 5, true))
        assertEquals("abcde", keptOf("ab", "abcdefgh", 5, true))
        assertEquals("the end stays when pasting in the middle", "aXXXb", keptOf("ab", "aXXXXXXb", 5, true))
        assertEquals("full", "abcde", keptOf("abcde", "abcdeZZ", 5, true))
        assertEquals("over the limit from elsewhere: it may shrink", "abcdefg", keptOf("abcdefgh", "abcdefg", 5, true))
        assertEquals("but not grow, nor be cut", "abcdefgh", keptOf("abcdefgh", "abcdefghi", 5, true))
        assertEquals("half an amount is a wrong amount", "", keptOf("", "1234567", 5, false))
        assertEquals("a half emoji is left out", "abcd", keptOf("abcd", "abcd\uD83D\uDE00", 5, true))
    }

    @Test fun `the mood card asks about the day it is for`() {
        assertEquals("How are you today?", moodQuestion("2026-12-22", "2026-12-22"))
        assertEquals("How were you?", moodQuestion("2026-12-21", "2026-12-22"))
    }

    @Test fun `a spreadsheet starts with the oldest day, whenever it was logged`() = runBlocking {
        val days = (10..19).map { "2026-12-$it" }
        store.edit { for (d in days.reversed()) create("waterLogs", "date" to d, "glasses" to 3) }
        assertEquals(days, Backup.csv(snap, "waterLogs").trimEnd().split("\r\n").drop(1).map { Regex("2026-12-1\\d").find(it)?.value })
    }

    @Test fun `a table opens in a spreadsheet as the web writes it`() = runBlocking {
        store.edit {
            create("moodLogs", "date" to DAY, "mood" to 4, "energy" to 3, "tags" to listOf("calm", "outdoors"), "note" to "Good \"walk\", then tea")
            create("moodLogs", "date" to "2026-12-21", "mood" to 4, "energy" to 3, "tags" to emptyList<String>(), "note" to "=SUM(A1)")
            remove("moodLogs", create("moodLogs", "date" to "2026-12-20", "mood" to 1, "energy" to 1, "tags" to emptyList<String>()).id)
        }
        val lines = Backup.csv(snap, "moodLogs").trimEnd().split("\r\n")
        assertEquals("id,createdAt,updatedAt,deletedAt,date,mood,energy,tags,note", lines[0])
        assertEquals(3, lines.size)
        assertTrue(lines[1], lines[1].endsWith("2026-12-21,4,3,[],'=SUM(A1)"))
        assertTrue(lines[2], lines[2].endsWith("""2026-12-22,4,3,"[""calm"",""outdoors""]","Good ""walk"", then tea""""))
    }
}
