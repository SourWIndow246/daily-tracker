package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Rules behind the Habits and Tasks screens. */
class ScreensTest {
    private var now = at("2026-12-01")
    private val store = Store(MemoryPersistence()) { now }
    private val snap get() = store.snapshot.value!!
    private val habit get() = habitsOf(snap).first()
    private fun input(name: String = "Read", perWeek: Int? = null, target: Int? = null, unit: String = "", rest: List<Int> = emptyList()) =
        HabitInput(name, "BookOpen", "teal", perWeek, rest, target, unit)
    private suspend fun add(i: HabitInput = input()) = store.edit { saveHabit(null, i, DAY) }
    private suspend fun done(vararg dates: DateKey) = store.edit { dates.forEach { tapHabit(habitsOf(snap).first(), it) } }

    // Habits

    @Test fun `new habits go last`() = runBlocking {
        add(input("A")); add(input("B")); add(input("C"))
        assertEquals(listOf("A", "B", "C"), habitsOf(snap).map { it.name })
    }

    @Test fun `turning counting off really clears the target`() = runBlocking {
        add(input(target = 20, unit = "pages"))
        store.edit { saveHabit(habit.id, input("Read more"), DAY) }
        assertNull(habit.target)
        assertNull(habit.unit)
        assertEquals("Read more", habit.name)
    }

    @Test fun `editing keeps a reminder set in the other app`() = runBlocking {
        add()
        store.edit { update("habits", habit.id, "reminderTime" to "08:00") }
        store.edit { saveHabit(habit.id, input("X"), DAY) }
        assertEquals("08:00", habit.row.str("reminderTime"))
    }

    @Test fun `a new target re-decides today only`() = runBlocking {
        add(input(target = 10))
        store.edit { setHabitCount(habit, "2026-12-21", 10); setHabitCount(habit, DAY, 10) }
        store.edit { saveHabit(habit.id, input(target = 20), DAY) }
        assertTrue(habit.doneOn("2026-12-21"))
        assertFalse(habit.doneOn(DAY))
    }

    @Test fun `weekly habits drop rest days`() = runBlocking {
        add(input(perWeek = 2, rest = listOf(0)))
        assertEquals(2, habit.perWeek)
        assertFalse(habit.restsOn("2026-12-20"))
    }

    @Test fun `targets are whole numbers from 2 to a lakh`() {
        assertEquals(10_000, parseTarget("10,000"))
        for (bad in listOf("", "1", "2.5", "100001", "x", "-4")) assertNull(bad, parseTarget(bad))
    }

    @Test fun `names suggest an icon`() {
        assertEquals("BookOpen", suggestIcon("Read 20 pages"))
        assertNull(suggestIcon("Zzz"))
    }

    @Test fun `a chosen icon stays, a missing one follows the name`() {
        assertEquals("Moon", iconFor("Moon", "Read"))
        assertEquals("the old everything icon", "BookOpen", iconFor("Repeat", "Read 20 pages"))
        assertEquals("one this app does not know", "Dumbbell", iconFor("Rocket", "Push-ups"))
        assertEquals("Target", iconFor("", "Zzz"))
    }

    @Test fun `a rest day clears done and doing it clears the rest`() = runBlocking {
        add(); done(DAY)
        store.edit { setRest(habit, DAY, true) }
        assertTrue(habit.restsOn(DAY))
        done(DAY)
        assertTrue(habit.doneOn(DAY))
        assertFalse(habit.restsOn(DAY))
        assertEquals("one log per day", 1, snap.live("habitLogs").size)
    }

    @Test fun `undoing a rest that never was writes nothing`() = runBlocking {
        add()
        store.edit { setRest(habit, DAY, false) }
        assertTrue(snap.live("habitLogs").isEmpty())
    }

    @Test fun `best streak bridges rest days but not misses`() = runBlocking {
        add()
        done("2026-12-02", "2026-12-03", "2026-12-05", "2026-12-07")
        assertEquals(2, habit.best(1))
        store.edit { setRest(habit, "2026-12-04", true) }
        assertEquals(3, habit.best(1))
    }

    @Test fun `best weekly streak counts weeks that met the target`() = runBlocking {
        add(input(perWeek = 2))
        done("2026-12-01", "2026-12-02", "2026-12-08", "2026-12-09", "2026-12-15")
        assertEquals(2, habit.best(1))
    }

    @Test fun `the rate starts when the habit did and leaves rest out`() = runBlocking {
        now = at("2026-12-19")
        add(); done("2026-12-19", "2026-12-20")
        assertEquals(0.5, habit.rate("2026-11-23", DAY, 1)!!, 0.0)
        store.edit { setRest(habit, "2026-12-21", true) }
        assertEquals(2 / 3.0, habit.rate("2026-11-23", DAY, 1)!!, 1e-9)
    }

    @Test fun `extra days in a week do not lift a weekly rate over full`() = runBlocking {
        now = at("2026-12-14")
        add(input(perWeek = 2)); done("2026-12-14", "2026-12-15", "2026-12-16")
        assertEquals("the week still running is not held against it", 1.0, habit.rate("2026-12-14", DAY, 1)!!, 0.0)
    }

    @Test fun `a weekly habit kept every week reads as fully kept, over any days`() = runBlocking {
        now = at("2026-10-05")
        add(input(perWeek = 3))
        // Every Monday, Wednesday and Friday up to Monday the 21st.
        done(*(0..11).flatMap { w -> listOf(0, 2, 4).map { "2026-10-05".plusDays(w * 7 + it) } }.filter { it <= "2026-12-21" }.toTypedArray())
        assertEquals(1.0, habit.rate("2026-12-17", "2026-12-22", 1)!!, 0.0)
        assertEquals(1.0, habit.rate("2026-12-10", "2026-12-16", 1)!!, 0.0)
        assertEquals(1.0, habit.rate("2026-11-24", "2026-12-22", 1)!!, 0.0)
        assertNull("no whole week yet, and nothing done in it", habit.rate("2026-12-22", "2026-12-22", 1))
    }

    @Test fun `a week that fell short counts`() = runBlocking {
        now = at("2026-12-07")
        add(input(perWeek = 2)); done("2026-12-07", "2026-12-14", "2026-12-15")
        assertEquals(0.75, habit.rate("2026-12-07", "2026-12-20", 1)!!, 0.0)
    }

    @Test fun `a habit with nothing due has no rate, not zero`() = runBlocking {
        now = at("2026-12-01")
        add()
        store.edit { create("pauses", "from" to "2026-12-10", "until" to "2026-12-22") }
        assertNull(habit.rate("2026-12-16", DAY, 1))
        assertNull("before it began", habit.rate("2026-11-01", "2026-11-05", 1))
        assertEquals(0.0, habit.rate("2026-12-01", "2026-12-05", 1)!!, 0.0)
    }

    @Test fun `week progress counts this week against its target`() = runBlocking {
        add(input(perWeek = 3)); done("2026-12-20", "2026-12-21")
        assertEquals(1 to 3, habit.weekProgress(DAY, 1))
        assertEquals(2 to 3, habit.weekProgress(DAY, 0))
    }

    @Test fun `the average counts empty days`() = runBlocking {
        now = at("2026-12-21")
        add(input(target = 20))
        store.edit { setHabitCount(habit, DAY, 15) }
        assertEquals(7.5, habit.average(DAY), 0.0)
    }

    @Test fun `moving renumbers the list and stops at its ends`() = runBlocking {
        add(input("A")); add(input("B")); add(input("C"))
        val ids = habitsOf(snap).map { it.id }
        store.edit { move("habits", ids, 2, -1) }
        assertEquals(listOf("A", "C", "B"), habitsOf(snap).map { it.name })
        store.edit { move("habits", habitsOf(snap).map { it.id }, 0, -1) }
        assertEquals(listOf("A", "C", "B"), habitsOf(snap).map { it.name })
    }

    @Test fun `resuming ends a pause yesterday, or drops one that began today`() = runBlocking {
        store.edit { create("pauses", "from" to "2026-12-20", "until" to null); create("pauses", "from" to DAY, "until" to null) }
        store.edit { live("pauses").forEach { resumePause(it, DAY) } }
        assertEquals(listOf("2026-12-21"), snap.live("pauses").map { it.str("until") })
    }

    // Quitting

    private suspend fun quit(vararg clean: DateKey): BadHabit {
        val h = store.edit { create("badHabits", "name" to "Snooze", "archived" to false, "order" to 0) }
        store.edit { clean.forEach { setClean(h.id, it, true) } }
        return badHabitsOf(snap).single()
    }

    @Test fun `an open today does not end a clean run, two open days do`() = runBlocking {
        val h = quit("2026-12-10", "2026-12-11", "2026-12-12", "2026-12-20", "2026-12-21")
        assertEquals(2, h.streak(DAY))
        assertEquals(0, h.streak("2026-12-23"))
        assertEquals(3, h.best(DAY))
        assertEquals(5, h.cleanInLast30(DAY))
    }

    @Test fun `clean days switch off again and keep one log`() = runBlocking {
        val h = quit(DAY)
        store.edit { setClean(h.row.id, DAY, false); setClean(h.row.id, "2026-12-21", false) }
        assertFalse(badHabitsOf(snap).single().cleanOn(DAY))
        assertEquals(1, snap.live("badHabitLogs").size)
    }

    // Tasks

    private suspend fun task(title: String, due: DateKey?, priority: Int = 2, doneAt: Long? = null) =
        run { now++; store.edit { create("tasks", "title" to title, "dueDate" to due, "priority" to priority, "doneAt" to doneAt) } }

    @Test fun `tasks fall into groups in order, empty ones left out`() = runBlocking {
        task("later", "2026-12-30"); task("late", "2026-12-01"); task("now", DAY); task("any", null); task("old", "2026-12-01", doneAt = 5)
        val g = groupTasks(snap.live("tasks"), DAY)
        assertEquals(listOf("Overdue=late", "Today=now", "Upcoming=later", "Someday=any", "Done=old"), g.map { (k, v) -> "$k=${v.single().str("title")}" })
        assertEquals(emptyMap<Bucket, List<Row>>(), groupTasks(emptyList(), DAY))
    }

    @Test fun `a group goes by priority, then date, then age, and done by newest`() = runBlocking {
        task("b", "2026-12-25"); task("c", "2026-12-25"); task("a", "2026-12-24"); task("top", "2026-12-31", 3)
        task("first", null, doneAt = 1); task("last", null, doneAt = 9)
        val g = groupTasks(snap.live("tasks"), DAY)
        assertEquals(listOf("top", "a", "b", "c"), g.getValue(Bucket.Upcoming).map { it.str("title") })
        assertEquals(listOf("last", "first"), g.getValue(Bucket.Done).map { it.str("title") })
    }

    @Test fun `a ticked task can be held in its old group for a moment`() = runBlocking {
        val t = task("x", DAY, doneAt = 5)
        assertEquals(setOf(Bucket.Today), groupTasks(listOf(t), DAY, mapOf(t.id to Bucket.Today)).keys)
    }

    @Test fun `done tasks can be cleared after 30 days`() = runBlocking {
        val month = 30 * 86_400_000L
        val t = task("x", null, doneAt = 1000)
        assertFalse(clearable(t, 1000 + month))
        assertTrue(clearable(t, 1001 + month))
        assertFalse(clearable(t.with("doneAt" to null), Long.MAX_VALUE))
    }

    @Test fun `cards keep the chosen order and new ones follow`() {
        val all = TODAY_CARDS.map { it.first }
        assertEquals(all, orderedCards(emptyList()))
        assertEquals(listOf("journal-today", "habits") + (all - setOf("journal-today", "habits")), orderedCards(listOf("journal-today", "gone", "habits", "habits")))
    }

    @Test fun `moving a card passes the ones that are not listed`() {
        val all = listOf("a", "b", "hidden", "c")
        val seen = listOf("a", "b", "c")
        assertEquals(listOf("b", "a", "hidden", "c"), movedCard(all, seen, "b", -1))
        assertEquals(listOf("a", "c", "hidden", "b"), movedCard(all, seen, "b", 1))
        assertEquals(all, movedCard(all, seen, "a", -1))
        assertEquals(all, movedCard(all, seen, "c", 1))
    }
}
