package com.dailytracker.app.steps

internal data class StepCounterSample(val raw: Int, val boot: Int, val day: String) {
    fun deltaFrom(previous: StepCounterSample?): Int {
        if (previous == null || previous.boot != boot || raw < previous.raw) return 0
        val delta = raw - previous.raw
        // Only the final step in an aggregate sample has a known time. Credit that step
        // when the sample interval crosses a local day boundary.
        return if (previous.day == day) delta else delta.coerceAtMost(1)
    }
}
