package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** The sky on the home island, and the little week on each habit. ParityTest checks it against the web. */
class SkyTest {
    @Test fun `the sky never jumps from one minute to the next`() {
        fun far(a: Int, b: Int) = listOf(16, 8, 0).maxOf { Math.abs((a shr it and 255) - (b shr it and 255)) }
        for (m in 0 until 1440) {
            val a = skyAt(m.toFloat()); val b = skyAt(((m + 1) % 1440).toFloat())
            assertTrue("$m", far(a.top, b.top) < 10 && far(a.ridges[3], b.ridges[3]) < 10)
        }
    }

    @Test fun `light words can be read on every sky`() {
        fun shine(c: Int): Double { val (r, g, b) = listOf(16, 8, 0).map { s -> (c shr s and 255) / 255.0 }.map { if (it <= 0.04045) it / 12.92 else Math.pow((it + 0.055) / 1.055, 2.4) }; return 0.2126 * r + 0.7152 * g + 0.0722 * b }
        for (m in 0 until 1440 step 5) for (kind in listOf("clear", "cloudy", "fog", "rain", "snow", "thunder")) {
            val s = skyAt(m.toFloat()).under(kind)
            assertTrue("$m $kind", (shine(s.muted) + 0.05) / (shine(s.scrim) + 0.05) >= 4.5)
        }
    }

    @Test fun `the little week ends today, oldest first`() = runBlocking {
        val store = Store(MemoryPersistence()) { at("2026-12-01") }
        store.edit { saveHabit(null, HabitInput("A", "Sun", "teal", null, emptyList(), null, ""), DAY) }
        fun habit() = habitsOf(store.snapshot.value!!).single()
        store.edit { tapHabit(habit(), DAY); tapHabit(habit(), "2026-12-20") }
        assertEquals(listOf(false, false, false, false, true, false, true), habit().lastDays(DAY))
    }
}
