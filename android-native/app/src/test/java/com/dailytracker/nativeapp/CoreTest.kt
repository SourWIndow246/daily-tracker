package com.dailytracker.nativeapp

import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class MemoryPersistence : Persistence {
    val rows = HashMap<Pair<String, String>, Row>()
    val meta = HashMap<String, JsonElement>()
    var broken = false
    override fun load() = rows.entries.groupBy({ it.key.first }, { it.value })
    override fun loadMeta() = HashMap(meta)
    override fun write(changes: List<Change>, meta: Map<String, JsonElement>) {
        if (broken) error("disk full")
        for (c in changes) { val r = c.row; if (r == null) rows.remove(c.table to c.id) else rows[c.table to c.id] = r }
        this.meta += meta
    }
}

const val DAY = "2026-12-22" // a Tuesday
fun at(date: DateKey): Long = LocalDate.parse(date).atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

class CoreTest {
    private var now = at("2026-12-01")
    private val disk = MemoryPersistence()
    private val store = Store(disk) { now }
    private fun day(date: DateKey = DAY) = Day(store.snapshot.value!!, date)
    private suspend fun habit(vararg extra: Pair<String, Any?>) = store.edit {
        create("habits", "name" to "Read", "icon" to "BookOpen", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0, *extra)
    }
    private suspend fun done(h: Row, vararg dates: DateKey) = store.edit {
        dates.forEach { create("habitLogs", "habitId" to h.id, "date" to it, "done" to true) }
    }

    @Test fun `ids are time ordered v7 uuids`() {
        val a = newId(1000); val b = newId(2000)
        assertTrue(a < b)
        assertEquals('7', a[14])
        assertTrue(a[19] in "89ab")
    }

    @Test fun `sleep wraps past midnight`() {
        assertEquals(8.0, hoursBetween("23:00", "07:00"), 0.0)
        assertEquals(0.0, hoursBetween("07:00", "07:00"), 0.0)
    }

    @Test fun `weeks start on the chosen day`() {
        assertEquals("2026-12-21", DAY.weekStart(1))
        assertEquals("2026-12-20", DAY.weekStart(0))
    }

    @Test fun `edits survive a restart`() = runBlocking {
        store.edit { upsertForDate("waterLogs", DAY, "glasses" to 3) }
        assertEquals(3, Day(Store(disk).open(), DAY).glasses)
    }

    @Test fun `a failed save changes nothing on screen`() = runBlocking {
        store.edit { upsertForDate("waterLogs", DAY, "glasses" to 3) }
        disk.broken = true
        assertTrue(runCatching { store.edit { upsertForDate("waterLogs", DAY, "glasses" to 4) } }.isFailure)
        assertEquals(3, day().glasses)
    }

    @Test fun `bad values are refused`() = runBlocking {
        val bad = listOf<suspend () -> Unit>(
            { store.edit { create("naps", "date" to DAY, "minutes" to 0) } },
            { store.edit { create("naps", "date" to "2026-02-30", "minutes" to 20) } },
            { store.edit { create("tasks", "title" to " ", "dueDate" to null, "priority" to 2, "doneAt" to null) } },
            { store.edit { create("tasks", "title" to "x", "priority" to 2, "doneAt" to null) } },
        )
        bad.forEach { assertTrue(runCatching { it() }.isFailure) }
        assertTrue(disk.rows.isEmpty())
    }

    @Test fun `one row per day, and a deleted day comes back clean`() = runBlocking {
        val a = store.edit { upsertForDate("moodLogs", DAY, "mood" to 4, "energy" to 3, "tags" to emptyList<String>(), "note" to "hike") }
        store.edit { upsertForDate("moodLogs", DAY, "mood" to 2) }
        assertEquals("hike", day().mood!!.str("note"))
        store.edit { remove("moodLogs", a.id) }
        assertNull(day().mood)
        val b = store.edit { upsertForDate("moodLogs", DAY, "mood" to 5, "energy" to 5, "tags" to emptyList<String>()) }
        assertEquals(a.id, b.id)
        assertNull(b.str("note"))
    }

    @Test fun `naps add to the night, and a nap alone is not a night`() = runBlocking {
        store.edit { create("naps", "date" to DAY, "minutes" to 30) }
        assertEquals("Night not logged yet", day().sleepLine)
        assertEquals("30 m nap", day().napLine)
        assertEquals(0.0, day().parts.first { it.label == "Sleep" }.done, 0.0)
        store.edit {
            create("naps", "date" to DAY, "minutes" to 20)
            upsertForDate("sleepLogs", DAY, "bedTime" to "23:00", "wakeTime" to "07:00", "hours" to 8.0, "quality" to 4)
        }
        assertEquals("8 h 50 m · Good", day().sleepLine)
        assertEquals("8 h at night + 50 m naps", day().napLine)
    }

    @Test fun `streaks survive an unfinished today, rest days and pauses`() = runBlocking {
        val h = habit("restDays" to listOf(0)) // Sundays off
        done(h, "2026-12-18", "2026-12-19", "2026-12-21")
        assertEquals(3, day().habits.single().streak)
        store.edit { create("pauses", "from" to "2026-12-16", "until" to "2026-12-17") }
        done(h, "2026-12-15")
        assertEquals(4, day().habits.single().streak)
        assertTrue(day("2026-12-20").habits.single().resting)
        assertEquals(0, day("2026-12-20").habitsDue)
        assertTrue(day("2026-12-16").paused)
    }

    @Test fun `a missed day breaks the streak`() = runBlocking {
        done(habit(), "2026-12-18", "2026-12-19", "2026-12-21")
        assertEquals(1, day().habits.single().streak)
    }

    @Test fun `a weekly habit leaves the list once met`() = runBlocking {
        val h = habit("schedule" to rowOf("kind" to "weekly", "timesPerWeek" to 2))
        done(h, "2026-12-14", "2026-12-15", "2026-12-21")
        assertEquals(1, day().habits.single().streak)
        done(h, DAY)
        assertEquals(2, day().habits.single().streak)
        assertEquals(0, day("2026-12-23").habits.size)
    }

    @Test fun `habits do not appear before they existed`() = runBlocking {
        habit()
        assertEquals(0, day("2026-11-30").habits.size)
    }

    @Test fun `tapping flips a plain habit with a single log`() = runBlocking {
        habit()
        repeat(3) { store.edit { tapHabit(habitsOf(store.snapshot.value!!).single(), DAY) } }
        assertTrue(day().habits.single().done)
        assertEquals(1, disk.rows.keys.count { it.first == "habitLogs" })
    }

    @Test fun `tapping a counted habit steps up to its target`() = runBlocking {
        habit("target" to 20, "unit" to "pages")
        assertEquals(listOf(1, 5, 200, 500), listOf(20, 100, 8000, 10000).map(::stepFor))
        repeat(19) { store.edit { tapHabit(day().habits.single().habit, DAY) } }
        assertEquals(19, day().habits.single().count)
        assertFalse(day().habits.single().done)
        store.edit { tapHabit(day().habits.single().habit, DAY) }
        assertTrue(day().habits.single().done)
        store.edit { tapHabit(day().habits.single().habit, DAY, back = true) }
        assertEquals(19, day().habits.single().count)
        assertFalse(day().habits.single().done)
    }

    @Test fun `tasks due or overdue show, and one ticked today stays`() = runBlocking {
        store.edit {
            fun task(title: String, due: DateKey?, doneAt: Long? = null) =
                create("tasks", "title" to title, "dueDate" to due, "priority" to 2, "doneAt" to doneAt)
            task("late", "2026-12-20"); task("today", DAY); task("tomorrow", "2026-12-23"); task("someday", null)
            task("ticked today", DAY, at(DAY)); task("ticked before", "2026-12-20", at("2026-12-20"))
        }
        assertEquals(listOf("late", "today", "ticked today"), day().tasks.map { it.str("title") })
    }

    @Test fun `progress skips hidden cards`() = runBlocking {
        store.edit { upsertForDate("waterLogs", DAY, "glasses" to 8) }
        assertEquals("1 of 4 areas done. Next: Mood", day().progressLine)
        store.edit { setSettings(settings.with("todayCards" to rowOf("order" to emptyList<String>(), "hidden" to listOf("health-mood")))) }
        assertEquals("1 of 3 areas done. Next: Sleep", day().progressLine)
    }

    // ---- backup

    private fun file(tables: JsonObject, vararg extra: Pair<String, Any?>) =
        rowOf("app" to "daily-tracker", "version" to 1, "settings" to rowOf("name" to "Sam", "lastPulledAt" to 99), "tables" to tables, *extra).toString()
    private fun nap(id: String, minutes: Any, updatedAt: Long = 5) =
        rowOf("id" to id, "createdAt" to 5, "updatedAt" to updatedAt, "deletedAt" to null, "date" to DAY, "minutes" to minutes)

    @Test fun `a backup round trips`() = runBlocking {
        habit(); store.edit { create("naps", "date" to DAY, "minutes" to 40) }
        val text = Backup.export(store.open())
        val other = Store(MemoryPersistence())
        assertEquals(2, Backup.restore(other, Backup.parse(text)).added)
        assertEquals("40 m nap", Day(other.open(), DAY).napLine)
    }

    @Test fun `restoring keeps newer local edits and never takes device settings`() = runBlocking {
        val id = store.edit { create("naps", "date" to DAY, "minutes" to 40) }.id
        val r = Backup.restore(store, Backup.parse(file(rowOf("naps" to listOf(nap(id, 10), nap(newId(), 15))))))
        assertEquals(listOf(1, 0, 1), listOf(r.added, r.updated, r.kept))
        assertEquals("55 m naps", day().napLine)
        assertEquals("Sam", store.open().settings.name)
        assertNull(store.open().settings.raw["lastPulledAt"])
    }

    @Test fun `one bad entry stops the whole import with its place named`() {
        val e = assertThrows(Backup.Problem::class.java) {
            Backup.parse(file(rowOf("naps" to listOf(nap(newId(), 10), nap(newId(), 9999)))))
        }
        assertEquals("naps, entry 2: minutes is not valid. Nothing was imported.", e.message)
        for (bad in listOf("", "[]", "{}", file(rowOf(), "version" to 2), file(rowOf(), "app" to "other"))) {
            assertThrows(Backup.Problem::class.java) { Backup.parse(bad) }
        }
    }
}
