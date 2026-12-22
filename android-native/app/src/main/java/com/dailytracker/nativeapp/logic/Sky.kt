package com.dailytracker.nativeapp.logic

import com.dailytracker.nativeapp.core.DateKey
import com.dailytracker.nativeapp.core.plusDays
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos

/**
 * The sky behind the greeting at a time of day. `light` is 0 at night and 1 by day, `glow` peaks at
 * sunrise and sunset, and `sun` and `moon` are how far across (0..1) each is while it is up.
 */
class Sky(val light: Float, val glow: Float, val sun: Float?, val moon: Float?)

private const val DAY = 24 * 60
private const val DAWN = 6 * 60 + 15
private const val DUSK = 18 * 60 + 15

private fun smooth(x: Float) = x.coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }
private fun bell(minutes: Int, centre: Int) = abs(minutes - centre).let { if (it >= 75) 0f else ((1 + cos(PI * it / 75)) / 2).toFloat() }

fun skyAt(minutes: Int): Sky {
    val light = smooth((minutes - DAWN + 45) / 90f) - smooth((minutes - DUSK + 45) / 90f)
    val sun = ((minutes - DAWN + 30) / 780f).takeIf { it in 0f..1f }
    val moon = ((minutes - DUSK - 15 + DAY) % DAY / 690f).takeIf { it in 0f..1f }
    return Sky(light, bell(minutes, DAWN) + bell(minutes, DUSK), sun, moon)
}

/** Whether it was done on each of the last days, oldest first. */
fun Habit.lastDays(today: DateKey, n: Int = 7): List<Boolean> = (n - 1 downTo 0).map { doneOn(today.plusDays(-it)) }
