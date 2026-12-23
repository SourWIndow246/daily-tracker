package com.dailytracker.app

import com.dailytracker.app.core.*
import com.dailytracker.app.logic.*
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** What the phone and Health Connect may write, and what they must leave alone. */
class MeasuredTest {
    private val store = Store(MemoryPersistence()) { at(DAY) }
    private val snap get() = store.snapshot.value!!
    private fun ms(t: String) = Instant.parse(t).toEpochMilli()
    private val steps get() = snap.on("stepLogs", DAY).single().let { it.int("steps") to it.str("source") }
    private fun night(start: String, end: String, awake: Long = 0) = SleepSession(ms(start), ms(end), 0, 0, awake)
    private suspend fun nights(vararg s: SleepSession) = store.edit { addNights(s.toList(), "2026-12-20", DAY) }

    @Test fun `phone and Health Connect show the higher count, not the sum`() = runBlocking {
        store.edit { addSteps(DAY, 4000, fromPhone = true) }
        store.edit { addSteps(DAY, 5000, fromPhone = false) }
        assertEquals(5000 to "health-connect", steps)
        store.edit { addSteps(DAY, 3000, fromPhone = false) }
        assertEquals("a corrected watch falls back to the phone", 4000 to "phone-sensor", steps)
    }

    @Test fun `a corrected weigh-in stays corrected`() = runBlocking {
        val read = listOf(WeighIn(ms("2026-12-21T07:10:00Z"), 0, 71.0))
        fun one() = snap.live("weightLogs").single().let { Triple(it.str("date"), it.num("weightKg"), it.str("source")) }
        store.edit { addWeighIns(read) }
        store.edit { changeWeight(snap.live("weightLogs").single(), 71.0, "2026-12-21", "After a run") }
        assertEquals("a note alone keeps the reading", Triple("2026-12-21", 71.0, "health-connect"), one())
        store.edit { changeWeight(snap.live("weightLogs").single(), 70.0, "2026-12-21", "") }
        store.edit { addWeighIns(read) }
        assertEquals(Triple("2026-12-21", 70.0, "manual"), one())
        assertEquals("07:10", snap.live("weightLogs").single().str("time"))
        store.edit { changeWeight(snap.live("weightLogs").single(), 70.0, DAY, "") }
        store.edit { addWeighIns(read) }
        assertEquals(Triple(DAY, 70.0, "manual"), one())
    }

    @Test fun `a weight typed today is newer than this morning's reading`() = runBlocking {
        store.edit { addWeighIns(listOf(WeighIn(ms("2026-12-22T07:00:00Z"), 0, 71.0))) }
        store.edit { logWeight(70.4, DAY, "", "19:30") }
        assertEquals(70.4, dailyWeights(snap.live("weightLogs")).single().kg, 0.0)
    }

    @Test fun `a weigh-in moved to another day stays there`() = runBlocking {
        val read = listOf(WeighIn(ms("2026-12-21T07:10:00Z"), 0, 71.0))
        store.edit { addWeighIns(read) }
        store.edit { changeWeight(snap.live("weightLogs").single(), 71.0, "2026-12-20", "") }
        store.edit { addWeighIns(read) }
        assertEquals("2026-12-20", snap.live("weightLogs").single().str("date"))
    }

    @Test fun `steps typed by hand are never replaced`() = runBlocking {
        store.edit { create("stepLogs", "date" to DAY, "steps" to 100, "source" to "manual") }
        store.edit { addSteps(DAY, 9000, fromPhone = false) }
        assertEquals(100 to "manual", steps)
    }

    @Test fun `impossible step counts are ignored and repeats write nothing`() = runBlocking {
        store.edit { addSteps(DAY, 0, false); addSteps(DAY, 300_000, false) }
        assertTrue(snap.live("stepLogs").isEmpty())
        store.edit { addSteps(DAY, 10, false) }
        val before = snap
        store.edit { addSteps(DAY, 10, false) }
        assertSame(before, snap)
    }

    @Test fun `the night is the longest sleep ending that day, without time awake`() = runBlocking {
        nights(night("2026-12-21T23:00:00Z", "2026-12-22T07:00:00Z", awake = 1_800_000), night("2026-12-22T13:00:00Z", "2026-12-22T14:00:00Z"))
        val n = snap.live("sleepLogs").single()
        assertEquals(listOf(DAY, "23:00", "07:00"), listOf(n.str("date"), n.str("bedTime"), n.str("wakeTime")))
        assertEquals(7.5, n.num("hours")!!, 0.0)
    }

    @Test fun `naps under half an hour and nights out of range are left out`() = runBlocking {
        nights(night("2026-12-22T13:00:00Z", "2026-12-22T13:20:00Z"), night("2026-12-17T23:00:00Z", "2026-12-18T07:00:00Z"))
        assertTrue(snap.live("sleepLogs").isEmpty())
    }

    @Test fun `a night you logged yourself stays, and your quality survives an update`() = runBlocking {
        store.edit { upsertForDate("sleepLogs", DAY, "bedTime" to "22:00", "wakeTime" to "06:00", "hours" to 8, "quality" to 5, "source" to "manual") }
        nights(night("2026-12-21T23:00:00Z", "2026-12-22T07:00:00Z"), night("2026-12-20T23:00:00Z", "2026-12-21T07:00:00Z"))
        assertEquals("22:00", snap.on("sleepLogs", DAY).single().str("bedTime"))
        store.edit { update("sleepLogs", snap.on("sleepLogs", "2026-12-21").single().id, "quality" to 4) }
        nights(night("2026-12-20T23:30:00Z", "2026-12-21T07:00:00Z"))
        val n = snap.on("sleepLogs", "2026-12-21").single()
        assertEquals("23:30" to 4, n.str("bedTime") to n.int("quality"))
    }

    @Test fun `weigh-ins come in once, at local time`() = runBlocking {
        val w = WeighIn(ms("2026-12-21T20:00:00Z"), 19_800, 72.004)
        store.edit { addWeighIns(listOf(w, w)) }
        store.edit { addWeighIns(listOf(w, WeighIn(0, 0, 0.0))) }
        val r = snap.live("weightLogs").single()
        assertEquals(listOf(DAY, "01:30"), listOf(r.str("date"), r.str("time"))); assertEquals(72.0, r.num("weightKg")!!, 0.0)
    }

    @Test fun `the step counter restarts from zero after a reboot`() {
        assertEquals(0, countedSteps(null, 5000)); assertEquals(20, countedSteps(5000, 5020)); assertEquals(0, countedSteps(5000, 10))
    }
}
