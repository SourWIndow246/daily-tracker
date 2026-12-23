package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** What the home screen widgets say, and what a tap on one writes. */
class WidgetTest {
    private val store = Store(MemoryPersistence()) { at(DAY) }
    private val snap get() = store.snapshot.value!!
    private val day get() = Day(snap, DAY)
    private fun Edit.habit(name: String, target: Int? = null) = saveHabit(null, HabitInput(name, "BookOpen", "teal", null, emptyList(), target, ""), "2026-12-01")
    private fun habit(name: String) = habitsOf(snap).first { it.name == name }
    private suspend fun tap(name: String, seen: Int) = habit(name).let { h -> store.edit { tapSeen(h, DAY, seen) } }
    private fun said(rows: List<WidgetRow>) = rows.map { (it.text + " " + it.side).trim() + if (it.done) " ✓" else "" }

    // Habits

    @Test fun `a ticked habit stays in its place when all of them fit`() = runBlocking {
        store.edit { habit("Read"); habit("Walk"); habit("Stretch") }
        tap("Read", 0)
        assertEquals(listOf("Read ✓", "Walk", "Stretch"), said(habitRows(day, 3)))
    }

    @Test fun `with too little room the habits still to do come first`() = runBlocking {
        store.edit { habit("Read"); habit("Walk"); habit("Stretch") }
        tap("Read", 0)
        assertEquals(listOf("Walk", "Stretch"), said(habitRows(day, 2)))
    }

    @Test fun `a widget without habits says why`() = runBlocking {
        store.open()
        assertEquals(listOf("No habits yet"), said(habitRows(day, 3)))
        store.edit { habit("Read"); create("pauses", "from" to DAY, "until" to DAY) }
        assertEquals(listOf("Paused today"), said(habitRows(day, 3)))
    }

    @Test fun `a second tap before the widget is redrawn does nothing`() = runBlocking {
        store.edit { habit("Read"); habit("Water plants", 3) }
        tap("Read", 0); tap("Read", 0)
        assertTrue(habit("Read").doneOn(DAY))
        tap("Water plants", 0); tap("Water plants", 0)
        assertEquals(1, habit("Water plants").countOn(DAY))
        tap("Water plants", 1); tap("Water plants", 2)
        assertTrue(habit("Water plants").doneOn(DAY))
    }

    @Test fun `a ticked habit can be taken back, but a full count does not run on`() = runBlocking {
        store.edit { habit("Read"); habit("Water plants", 2) }
        tap("Read", 0)
        assertEquals("what the widget passes on for a ticked one", 1, habitRows(day, 3).first { it.text == "Read" }.seen)
        tap("Read", 1)
        assertFalse(habit("Read").doneOn(DAY))
        tap("Water plants", 0); tap("Water plants", 1); tap("Water plants", 2)
        assertEquals(2, habit("Water plants").countOn(DAY))
    }

    // Your day

    @Test fun `tasks of the day can be ticked off, and only once`() = runBlocking {
        store.edit {
            create("tasks", "title" to "Call the bank", "dueDate" to DAY, "priority" to 2, "doneAt" to null)
            create("tasks", "title" to "Next week", "dueDate" to "2026-12-29", "priority" to 2, "doneAt" to null)
        }
        fun rows() = widgetRows(snap, day, listOf("tasks"), DAY).single()
        assertEquals(listOf("Call the bank"), said(rows()))
        val id = rows().single().task!!
        store.edit { finishTask(id, at(DAY)) }
        store.edit { finishTask(id, at(DAY) + 5_000) }
        assertEquals("the first time counts", at(DAY), snap.live("tasks").first { it.id == id }.long("doneAt"))
        assertEquals(listOf("All tasks done"), said(rows()))
    }

    @Test fun `a goal's row says how far along it is`() = runBlocking {
        store.edit { addWater(DAY, 2); addSteps(DAY, 5000, fromPhone = true) }
        val rows = widgetRows(snap, day, listOf("water", "steps", "spent"), DAY).flatten()
        assertEquals(listOf(0.25f, 0.5f, null), rows.map { it.share })
    }

    @Test fun `a narrow widget keeps the names and shortens the values`() {
        fun brief(text: String, side: String) = WidgetRow(text, side).brief().let { it.text to it.side }
        assertEquals("a + leaves room for one of the two, and the drops say what it is", "5 of 8" to "", WidgetRow("Water", "5 of 8", water = true).brief().let { it.text to it.side })
        assertEquals("Steps" to "6,240", brief("Steps", "6,240 of 10,000"))
        assertEquals("Read" to "", brief("Read", "+3 more"))
        assertEquals("Spent" to "₹1,240", brief("Spent today", "₹1,240"))
        assertEquals("a long sum is kept whole", "Spent" to "₹12,40,000", brief("Spent today", "₹12,40,000"))
    }

    // One number

    @Test fun `water shows glasses, the goal and the week`() = runBlocking {
        store.edit { addWater(DAY, 5); addWater("2026-12-21", 10); addWater("2026-12-14", 9) }
        val f = figure("water", snap, day)
        assertEquals(listOf("5", "of 8 glasses"), listOf(f.value, f.unit))
        assertEquals(0.625f, f.share)
        assertEquals("against the best of the goal and the week, and nothing older than seven days", listOf(0f, 0f, 0f, 0f, 0f, 1f, 0.5f), f.week)
        assertEquals("where the goal lies", 0.8f, f.goal)
    }

    @Test fun `spending has no goal, so its week is against its biggest day`() = runBlocking {
        store.edit {
            create("expenses", "date" to DAY, "amount" to 25000, "category" to "Food", "note" to "")
            create("expenses", "date" to "2026-12-20", "amount" to 100000, "category" to "Food", "note" to "")
            create("expenses", "date" to "2026-11-30", "amount" to 7750, "category" to "Food", "note" to "")
        }
        val f = figure("spent", snap, day)
        assertEquals(listOf("₹250", "today", "₹1,250 this month"), listOf(f.value, f.unit, f.note))
        store.edit { create("expenses", "date" to "2026-12-02", "amount" to 4060, "category" to "Food", "note" to "") }
        assertEquals("without the paise", "₹1,291 this month", figure("spent", snap, day).note)
        assertNull(f.share); assertNull(f.goal)
        assertEquals(listOf(0f, 0f, 0f, 0f, 1f, 0f, 0.25f), f.week)
    }

    @Test fun `a week with nothing in it has empty bars, not a crash`() = runBlocking {
        store.open()
        assertEquals(List(7) { 0f }, figure("spent", snap, day).week)
        assertEquals("0", figure("steps", snap, day).value)
    }

    // Mood

    @Test fun `the mood widget knows today and the days before it`() = runBlocking {
        store.edit { saveMood(DAY, 4, null); saveMood("2026-12-20", 2, null); saveMood("2026-12-10", 5, null) }
        assertEquals(listOf(null, null, null, null, 2, null, 4), moodWeek(snap, DAY))
    }

    // Shapes

    @Test fun `the shape follows the room`() {
        assertEquals(Shape.Low, shapeFor(160, 60))
        assertEquals(Shape.Low, shapeFor(340, 90))
        assertEquals(Shape.Small, shapeFor(160, 180))
        assertEquals(Shape.Wide, shapeFor(340, 180))
        assertEquals("a home screen that does not say", Shape.Small, shapeFor(0, 0))
    }
}
