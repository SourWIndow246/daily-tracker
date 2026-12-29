package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.LocalDateTime
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

private const val NOW_DAY: DateKey = "2026-12-10"

class HandyTest {
    private val store = Store(MemoryPersistence()) { at("2026-06-01") }
    private val snap get() = store.snapshot.value!!
    private suspend fun add(table: String, vararg f: Pair<String, Any?>): Row { store.open(); return store.edit { create(table, *f) } }
    private suspend fun spent(date: DateKey, rupees: Double, note: String? = null, category: String = "Food") =
        add("expenses", "date" to date, "amount" to (rupees * 100).toLong(), "category" to category, "note" to (note ?: Unset))
    private suspend fun task(title: String, due: DateKey?) = add("tasks", "title" to title, "dueDate" to due, "priority" to 2, "doneAt" to null)

    @Test fun `a typed line is read as on the web`() {
        val file = Json.parseToJsonElement(javaClass.getResource("/lines.json")!!.readText()).jsonObject
        fun names(k: String) = file.getValue(k).jsonArray.map { it.jsonPrimitive.content }
        fun notes(k: String) = file.getValue(k).jsonArray.map { it.jsonObject }.map { it.str("name")!! to it.str("note")!! }
        val known = LineWords(names("categories"), names("sources"), notes("spent"), notes("got"))
        for (c in file.getValue("cases").jsonArray.map { it.jsonObject }) {
            val text = c.str("text")!!
            val got = readLine(text, file.str("today")!!, known)
            fun want(k: String) = (c[k] as? JsonArray)?.map { it.jsonPrimitive.content }
            assertEquals(text, want("task"), got?.let { listOf(it.title, it.due) })
            assertEquals(text, c.str("first"), if (got?.money?.sure == true) "money" else "task")
            assertEquals(text, want("money"), got?.money?.let { listOf(if (it.income) "in" else "out", "${it.amount}", it.name, it.note, it.date) })
        }
    }

    @Test fun `search finds every word in every kind, newest first`() = runBlocking {
        val t = task("Buy chai masala", null)
        val e = spent("2026-12-01", 20.5, "Chai at work")
        val j = add("journal", "date" to "2026-12-04", "body" to "Had CHAI with Alex")
        assertEquals(listOf(j.id, e.id, t.id), search(snap, "chai").map { it.row.id })
        assertEquals(listOf(e.id), search(snap, "work chai").map { it.row.id })
        assertEquals(listOf(e.id), search(snap, "20.5").map { it.row.id })
        for (shown in listOf("₹20.50", "20.50", "₹20.5")) assertEquals(shown, listOf(e.id), search(snap, shown).map { it.row.id })
        assertTrue(search(snap, "  ").isEmpty())
        val long = "word ".repeat(60) + "needle " + "word ".repeat(60)
        assertTrue(snippet(long, "needle").let { it.startsWith("… ") && "needle" in it })
        assertEquals("short needle", snippet("short needle", "needle"))
    }

    @Test fun `in dark mode no sky is bright, and night stays as it is`() {
        fun light(c: Int) = (0.299 * (c shr 16 and 255) + 0.587 * (c shr 8 and 255) + 0.114 * (c and 255)) / 255
        for (h in 0..23) for (kind in listOf("clear", "cloudy", "snow", "thunder")) {
            val s = skyAt(h * 60f).under(kind).inEvening()
            for (c in s.ridges + s.top + s.bottom + s.cloud + s.tree) assertTrue("$h $kind ${c.toString(16)}", light(c) < 0.42)
        }
        val night = skyAt(23 * 60f)
        assertEquals(light(night.top), light(night.inEvening().top), 0.03)
    }

    @Test fun `in dark mode white words read over the sun, and the moon stays pale`() {
        fun lum(c: Int, wash: Double) = listOf(16 to 0.2126, 8 to 0.7152, 0 to 0.0722).sumOf { (s, w) ->
            val v = ((c shr s and 255) * (1 - wash) + (0x10122e shr s and 255) * wash) / 255
            w * if (v <= 0.04045) v / 12.92 else Math.pow((v + 0.055) / 1.055, 2.4)
        }
        // The wash under the title is weakest on the widget, about 0.28.
        for (m in 6 * 60..19 * 60 step 15) {
            val c = 1.05 / (lum(skyAt(m.toFloat()).inEvening().body, 0.28) + 0.05)
            assertTrue("$m $c", c >= 3)
        }
        for (kind in listOf("clear", "cloudy")) assertEquals(0xf5f2df, skyAt(23 * 60f).under(kind).inEvening().body)
    }

    @Test fun `late tasks move to today and back`() = runBlocking {
        val late = listOf(task("a", "2026-12-01"), task("b", "2026-12-05"))
        store.edit { moveToToday(late, NOW_DAY) }
        assertEquals(setOf(NOW_DAY), snap.live("tasks").map { it.str("dueDate") }.toSet())
        store.edit { moveBack(late) }
        assertEquals(listOf("2026-12-01", "2026-12-05"), snap.live("tasks").mapNotNull { it.str("dueDate") }.sorted())
    }

    @Test fun `what is left of a budget is shared over the days to come`() {
        assertEquals(10000, leftPerDay(100000, 0, "2026-12-22"))
        assertEquals(16600, leftPerDay(100000, 50000, "2026-12-29"))
        assertEquals(0, leftPerDay(100, 500, "2026-12-01"))
    }

    @Test fun `only what is bought again is offered again`() = runBlocking {
        for (d in listOf("2026-12-01", "2026-12-02", "2026-12-03")) spent(d, 20.0, "Chai")
        repeat(2) { spent("2026-12-05", 90.0) }
        spent("2026-12-05", 7.0, "Once")
        assertEquals(listOf("Chai" to 2000L, "" to 9000L), usualExpenses(snap, NOW_DAY).map { it.note to it.amount })
    }

    @Test fun `a reminder can be answered, and an answer that is no longer needed changes nothing`() = runBlocking {
        val h = add("habits", "name" to "Read", "icon" to "Sun", "color" to "teal", "schedule" to rowOf("kind" to "daily"), "archived" to false, "order" to 0, "reminderTime" to "20:00")
        val m = add("medications", "name" to "Iron", "times" to listOf("09:00"), "archived" to false, "order" to 0)
        store.edit { setSettings(settings.withReminder(WATER_REMINDER, "enabled" to true)) }
        val r = remindersFrom(snap, LocalDateTime.parse("${NOW_DAY}T00:00")).filter { it.at.toLocalDate().key() == NOW_DAY }
        val acts = r.mapNotNull { it.act }.distinct()
        assertEquals(setOf("water", "habit ${h.id}", "med ${m.id} 0"), acts.toSet())
        repeat(2) { for (a in acts.filter { it != "water" }) store.edit { answer(a, NOW_DAY) } }
        assertTrue(habitsOf(snap).single().doneOn(NOW_DAY))
        assertEquals(1, snap.live("medLogs").size)
        store.edit { answer("water", NOW_DAY) }
        assertEquals(1, snap.on("waterLogs", NOW_DAY).single().int("glasses"))
        assertTrue(answered(snap, "habit ${h.id}", NOW_DAY) && answered(snap, "med ${m.id} 0", NOW_DAY) && !answered(snap, "water", NOW_DAY))
        store.edit { answer("habit gone", NOW_DAY) }
        assertTrue(answered(snap, "habit gone", NOW_DAY) && answered(snap, "med gone 0", NOW_DAY))
    }

    @Test fun `a reminder put off comes back unless it has been logged or is long past`() = runBlocking {
        val m = add("medications", "name" to "Iron", "times" to listOf("23:15"), "archived" to false, "order" to 0)
        val dose = "med ${m.id} 0"
        val due = LocalDateTime.parse("2026-12-11T00:15")
        assertTrue("a dose crosses midnight", asksAgain(snap, dose, NOW_DAY, due, due))
        assertTrue("a short restart", asksAgain(snap, dose, NOW_DAY, due, due.plusHours(1)))
        assertFalse("the phone was off all night", asksAgain(snap, dose, NOW_DAY, due, due.plusHours(9)))
        assertFalse("a glass counts for its own day", asksAgain(snap, "water", NOW_DAY, due, due))
        assertFalse("nor the evening log", asksAgain(snap, null, NOW_DAY, due, due))
        val evening = LocalDateTime.parse("2026-12-10T22:00")
        assertTrue(asksAgain(snap, "water", NOW_DAY, evening, evening) && asksAgain(snap, null, NOW_DAY, evening, evening))
        store.edit { answer(dose, NOW_DAY) }
        assertFalse(asksAgain(snap, dose, NOW_DAY, due, due))
    }
}
