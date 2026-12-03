package com.dailytracker.app.steps

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

internal data class StepCounterSample(val raw: Int, val boot: Int) {
    fun deltaFrom(previous: StepCounterSample?): Int {
        if (previous == null || previous.boot != boot || raw < previous.raw) return 0
        return raw - previous.raw
    }
}

internal fun stepSampleDay(timeMillis: Long, zone: TimeZone = TimeZone.getDefault()): String {
    val format = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    format.timeZone = zone
    return format.format(Date(timeMillis))
}
