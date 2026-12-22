package com.dailytracker.nativeapp

import com.dailytracker.nativeapp.core.*
import com.dailytracker.nativeapp.logic.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** The sky behind the greeting, and the little week on each habit. */
class SkyTest {
    @Test fun `it is dark at midnight and bright at noon`() {
        assertEquals(0f, skyAt(0).light, 0f); assertEquals(1f, skyAt(12 * 60).light, 0f)
        assertNull(skyAt(0).sun); assertNotNull(skyAt(0).moon)
        assertNotNull(skyAt(12 * 60).sun); assertNull(skyAt(12 * 60).moon)
    }

    @Test fun `sunrise and sunset glow, noon and midnight do not`() {
        assertTrue(skyAt(6 * 60 + 15).glow > 0.8f); assertTrue(skyAt(18 * 60 + 15).glow > 0.8f)
        assertEquals(0f, skyAt(12 * 60).glow, 0f); assertEquals(0f, skyAt(0).glow, 0f)
    }

    @Test fun `the sky never jumps from one minute to the next`() {
        for (m in 0 until 1440) {
            val a = skyAt(m); val b = skyAt((m + 1) % 1440)
            assertTrue("$m", Math.abs(a.light - b.light) < 0.03f && Math.abs(a.glow - b.glow) < 0.03f)
            for (x in listOfNotNull(a.sun, a.moon)) assertTrue("$m", x in 0f..1f)
        }
    }

    @Test fun `the sun and moon cross from left to right`() {
        assertTrue(skyAt(9 * 60).sun!! < skyAt(15 * 60).sun!!)
        assertTrue(skyAt(21 * 60).moon!! < skyAt(3 * 60).moon!!)
    }

    @Test fun `the little week ends today, oldest first`() = runBlocking {
        val store = Store(MemoryPersistence()) { at("2026-12-01") }
        store.edit { saveHabit(null, HabitInput("A", "Sun", "teal", null, emptyList(), null, ""), DAY) }
        fun habit() = habitsOf(store.snapshot.value!!).single()
        store.edit { tapHabit(habit(), DAY); tapHabit(habit(), "2026-12-20") }
        assertEquals(listOf(false, false, false, false, true, false, true), habit().lastDays(DAY))
    }
}
