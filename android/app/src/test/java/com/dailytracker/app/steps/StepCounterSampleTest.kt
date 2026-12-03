package com.dailytracker.app.steps

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant
import java.util.TimeZone

class StepCounterSampleTest {
    @Test
    fun firstSampleAfterEnableEstablishesBaseline() {
        val first = StepCounterSample(1200, 8)
        assertEquals(0, first.deltaFrom(null))
        assertEquals(7, first.copy(raw = 1207).deltaFrom(first))
    }

    @Test
    fun persistedBaselineContinuesSameDayAfterRestart() {
        val persisted = StepCounterSample(512, 8)
        assertEquals(14, persisted.copy(raw = 526).deltaFrom(persisted))
        assertEquals(0, persisted.deltaFrom(persisted))
    }

    @Test
    fun newBootOrResetRebasesWithoutImportingTheCounter() {
        val persisted = StepCounterSample(512, 8)
        val newBoot = StepCounterSample(645, 9)
        val reset = persisted.copy(raw = 10)
        assertEquals(0, newBoot.deltaFrom(persisted))
        assertEquals(0, reset.deltaFrom(persisted))
        assertEquals(5, newBoot.copy(raw = 650).deltaFrom(newBoot))
        assertEquals(5, reset.copy(raw = 15).deltaFrom(reset))
    }

    @Test
    fun sampleCrossingMidnightPreservesTheFullBatch() {
        val previous = StepCounterSample(512, 8)
        val afterMidnight = previous.copy(raw = 520)
        val zone = TimeZone.getTimeZone("Asia/Kolkata")
        val before = Instant.parse("2026-11-29T18:29:59Z").toEpochMilli()
        val after = Instant.parse("2026-11-29T18:30:01Z").toEpochMilli()

        assertEquals("2026-11-29", stepSampleDay(before, zone))
        assertEquals("2026-11-30", stepSampleDay(after, zone))
        assertEquals(8, afterMidnight.deltaFrom(previous))
        assertEquals(10, afterMidnight.copy(raw = 530).deltaFrom(afterMidnight))
    }
}
