package com.dailytracker.app.steps

import org.junit.Assert.assertEquals
import org.junit.Test

class StepCounterSampleTest {
    private val firstDay = "2026-11-29"
    private val nextDay = "2026-11-30"

    @Test
    fun firstSampleAfterEnableEstablishesBaseline() {
        val first = StepCounterSample(1200, 8, firstDay)
        assertEquals(0, first.deltaFrom(null))
        assertEquals(7, first.copy(raw = 1207).deltaFrom(first))
    }

    @Test
    fun persistedBaselineContinuesSameDayAfterRestart() {
        val persisted = StepCounterSample(512, 8, firstDay)
        assertEquals(14, persisted.copy(raw = 526).deltaFrom(persisted))
        assertEquals(0, persisted.deltaFrom(persisted))
    }

    @Test
    fun newBootOrResetRebasesWithoutImportingTheCounter() {
        val persisted = StepCounterSample(512, 8, firstDay)
        val newBoot = StepCounterSample(645, 9, firstDay)
        val reset = persisted.copy(raw = 10)
        assertEquals(0, newBoot.deltaFrom(persisted))
        assertEquals(0, reset.deltaFrom(persisted))
        assertEquals(5, newBoot.copy(raw = 650).deltaFrom(newBoot))
        assertEquals(5, reset.copy(raw = 15).deltaFrom(reset))
    }

    @Test
    fun sampleCrossingMidnightCreditsItsOneKnownStep() {
        val previous = StepCounterSample(512, 8, firstDay)
        val afterMidnight = previous.copy(raw = 520, day = nextDay)
        assertEquals(0, previous.copy(day = nextDay).deltaFrom(previous))
        assertEquals(1, afterMidnight.deltaFrom(previous))
        assertEquals(10, afterMidnight.copy(raw = 530).deltaFrom(afterMidnight))
    }
}
