package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class ExtrasTest {
    private val today = "2026-03-05"

    // The big widget

    @Test fun `a widget keeps its chosen sections and an unset one gets the usual three`() {
        assertEquals(listOf("habits", "water", "spent"), widgetSections(null))
        assertEquals(listOf("habits", "water", "spent"), widgetSections("nonsense"))
        assertEquals(listOf("steps", "habits"), widgetSections("steps, habits,steps,old"))
    }

    private fun rows(vararg names: String) = names.map { WidgetRow(it) }
    private fun shown(room: Int, vararg blocks: List<WidgetRow>) = fitRows(blocks.toList(), room).map { (it.text + " " + it.side).trim() }

    @Test fun `everything shows when there is room`() = assertEquals(listOf("a", "b", "w"), shown(3, rows("a", "b"), rows("w")))

    @Test fun `a long list gives way so later sections still show, and says how many are hidden`() =
        assertEquals(listOf("a", "b +2 more", "w"), shown(3, rows("a", "b", "c", "d"), rows("w")))

    @Test fun `with too little room the first sections win`() {
        assertEquals(listOf("a +1 more", "w"), shown(2, rows("a", "b"), rows("w"), rows("s")))
        assertEquals(emptyList<String>(), shown(0, rows("a")))
    }

    @Test fun `the widget lists what is left of the day`() = runBlocking {
        val store = Store(MemoryPersistence()) { at(today) }
        store.edit {
            saveHabit(null, HabitInput("Read", "Book", "teal", null, emptyList(), null, ""), today)
            saveHabit(null, HabitInput("Walk", "Footprints", "teal", null, emptyList(), null, ""), today)
            addWater(today, 3)
            create("focusSessions", "date" to today, "startedAt" to at(today), "minutes" to 25, "taskId" to null)
        }
        store.edit { tapHabit(habitsOf(store.snapshot.value!!).first { it.name == "Read" }, today) }
        val s = store.snapshot.value!!
        val got = widgetRows(s, Day(s, today), listOf("habits", "water", "focus", "meds"), today)
        assertEquals(listOf(listOf("Walk"), listOf("Water"), listOf("Focus"), listOf("No medicines due today")), got.map { b -> b.map { it.text } })
        assertEquals(listOf("", "3 of 8", "25 m", ""), got.map { it[0].side })
        assertNotNull(got[0][0].habit)
        assertTrue(got[1][0].water)
    }

    // The chart

    private val whole = 0f..100f

    @Test fun `zooming keeps the touched day in place and stops at a week`() {
        assertEquals(20f..60f, zoomed(0f..80f, whole, 40f, 2f, 0f))
        val tight = zoomed(40f..50f, whole, 45f, 10f, 0f)
        assertEquals(7f, tight.endInclusive - tight.start, 0.001f)
        assertEquals(45f, (tight.start + tight.endInclusive) / 2, 0.001f)
    }

    @Test fun `zooming out and moving stay inside the data`() {
        assertEquals(whole, zoomed(20f..60f, whole, 40f, 0.1f, 0f))
        assertEquals(60f..100f, zoomed(20f..60f, whole, 40f, 1f, 500f))
        assertEquals(0f..40f, zoomed(20f..60f, whole, 40f, 1f, -500f))
        assertEquals(0f..3f, zoomed(0f..3f, 0f..3f, 1f, 4f, 0f))
    }

    // The month

    @Test fun `last month's recap is offered in the first week only`() = runBlocking {
        val store = Store(MemoryPersistence()) { at(today) }
        store.edit { for (d in 1..3) upsertForDate("moodLogs", "2026-02-0$d", "mood" to 4, "energy" to 3, "tags" to emptyList<String>()) }
        val s = store.snapshot.value!!
        assertEquals("2026-02", recapOffer(s, "2026-03-07"))
        assertNull(recapOffer(s, "2026-03-08"))
        assertNull(recapOffer(s, "2026-04-01"))
    }

    @Test fun `a month sums up in a few tiles`() = runBlocking {
        val store = Store(MemoryPersistence()) { at(today) }
        store.edit {
            upsertForDate("moodLogs", "2026-02-01", "mood" to 4, "energy" to 3, "tags" to emptyList<String>())
            upsertForDate("sleepLogs", "2026-02-01", "bedTime" to "23:00", "wakeTime" to "06:30", "hours" to 7.5, "quality" to 3)
            create("expenses", "date" to "2026-02-02", "amount" to 123_400, "category" to "Food")
        }
        val r = recapOf(store.snapshot.value!!, "2026-02", today, null)
        assertEquals(listOf("Average mood" to "4.0 / 5", "Average sleep" to "7 h 30 min", "Spent" to "₹1,234"), r.tiles.map { it.first to it.second })
    }

    @Test fun `numbers count up and land exactly`() {
        assertEquals("₹60,000", counting("₹1,20,000", 0.5f))
        assertEquals("1.9", counting("3.8", 0.5f))
        assertEquals("0 h 00 min", counting("7 h 05 min", 0f))
        assertEquals("7 h 05 min", counting("7 h 05 min", 1f))
        assertEquals("No numbers", counting("No numbers", 0.3f))
    }
}
