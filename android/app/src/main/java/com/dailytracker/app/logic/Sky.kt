package com.dailytracker.app.logic

import com.dailytracker.app.core.DateKey
import com.dailytracker.app.core.plusDays
import kotlin.math.PI
import kotlin.math.floor
import kotlin.math.sin

// The sky on the home island. Mirrors src/features/today/{sky,skyScrub}.ts and weather/skyWeather.ts;
// golden.json holds the web app's answers. Colours are 0xRRGGBB, minutes count from midnight.

enum class Phase { dawn, day, dusk, night }

class Sky(
    val phase: Phase,
    val top: Int, val bottom: Int, val body: Int, val halo: Int,
    /** Far to near. */
    val ridges: List<Int>,
    val tree: Int, val cloud: Int,
    /** Lies under the words so they read on every sky. */
    val scrim: Int, val text: Int,
    val clouds: Float, val stars: Float,
    /** Weather leaves the words as they were. */
    val muted: Int = mix(text, scrim, 0.14),
)

private val SKIES = mapOf(
    Phase.dawn to Sky(Phase.dawn, 0xe8a3b5, 0xfcdcb8, 0xfff3d9, 0xffd2a8, listOf(0xdba2ae, 0xbb7d93, 0x8f5a7c, 0x5f4068), 0x3b2850, 0xffeadf, 0x4a2a45, 0xfff7ef, 0.85f, 0f),
    Phase.day to Sky(Phase.day, 0x6fbde6, 0xd9f0f3, 0xfffbe0, 0xfff2a8, listOf(0xa8d7d0, 0x6db4a8, 0x2f8f86, 0x0f6a63), 0x0a4742, 0xffffff, 0x0e5a54, 0xffffff, 0.95f, 0f),
    Phase.dusk to Sky(Phase.dusk, 0x5a4a92, 0xf5b06a, 0xffe2ae, 0xffbf7a, listOf(0xbb7189, 0x8c5783, 0x5c4275, 0x3a2f5d), 0x231b42, 0xf4b8a2, 0x3a2a5a, 0xfff4e8, 0.8f, 0.15f),
    Phase.night to Sky(Phase.night, 0x091030, 0x1f3766, 0xf5f2df, 0x9fb3e8, listOf(0x26406f, 0x1b2f5a, 0x12223f, 0x0a1429), 0x050b1c, 0x3c5288, 0x0b1530, 0xf4f7ff, 0.35f, 1f),
)
private val CHANGES = listOf(5 * 60 to Phase.dawn, 8 * 60 to Phase.day, 17 * 60 to Phase.dusk, 20 * 60 to Phase.night)
private const val BLEND = 45.0
private const val DAY = 24 * 60
private const val SUNRISE = 5 * 60 + 30
private const val SUNSET = 19 * 60 + 30

private fun mix(a: Int, b: Int, t: Double): Int = listOf(16, 8, 0).fold(0) { out, s ->
    val from = a shr s and 255
    out or (Math.round(from + ((b shr s and 255) - from) * t).toInt() shl s)
}

private fun blend(a: Sky, b: Sky, t: Double) = if (t == 0.0) a else Sky(
    if (t < 0.5) a.phase else b.phase, mix(a.top, b.top, t), mix(a.bottom, b.bottom, t), mix(a.body, b.body, t), mix(a.halo, b.halo, t),
    a.ridges.zip(b.ridges) { x, y -> mix(x, y, t) }, mix(a.tree, b.tree, t), mix(a.cloud, b.cloud, t), mix(a.scrim, b.scrim, t), mix(a.text, b.text, t),
    (a.clouds + (b.clouds - a.clouds) * t).toFloat(), (a.stars + (b.stars - a.stars) * t).toFloat(),
)

/** One of the four skies, or a blend of two for a while around each change. */
fun skyAt(minute: Float): Sky {
    val m = wrapMinute(minute)
    CHANGES.forEachIndexed { i, (at, to) ->
        val from = CHANGES[(i + 3) % 4].second
        if (m >= at - BLEND / 2 && m < at + BLEND / 2) return blend(SKIES.getValue(from), SKIES.getValue(to), (m - (at - BLEND / 2)) / BLEND)
    }
    return SKIES.getValue(CHANGES.lastOrNull { m >= it.first }?.second ?: Phase.night)
}

/** How far each weather pulls the sky to grey and to dark, and what is left of the sun, stars and clouds. */
private class Look(val grey: Double, val dark: Double, val body: Float, val stars: Float, val clouds: Float)
private val LOOKS = mapOf(
    "clear" to Look(0.0, 0.0, 1f, 1f, 0f), "partly-cloudy" to Look(0.1, 0.02, 0.9f, 0.8f, 0f), "cloudy" to Look(0.45, 0.12, 0.4f, 0.25f, 0.75f),
    "fog" to Look(0.55, 0.04, 0.35f, 0.2f, 0.5f), "drizzle" to Look(0.5, 0.16, 0.3f, 0.15f, 0.8f), "rain" to Look(0.6, 0.24, 0.2f, 0.08f, 0.85f),
    "snow" to Look(0.4, 0.08, 0.3f, 0.15f, 0.8f), "thunder" to Look(0.7, 0.38, 0.12f, 0.04f, 0.9f),
)

private fun toGrey(c: Int, t: Double): Int {
    val y = Math.round(0.299 * (c shr 16 and 255) + 0.587 * (c shr 8 and 255) + 0.114 * (c and 255)).toInt()
    return mix(c, y * 0x010101, t)
}
private fun dim(c: Int, grey: Double, dark: Double) = mix(toGrey(c, grey), 0x0a0f18, dark)

/** How much of the sun or moon shows. */
fun seenThrough(kind: String): Float = LOOKS.getValue(kind).body

fun Sky.under(kind: String): Sky {
    if (kind == "clear") return this
    val l = LOOKS.getValue(kind)
    val wet = kind == "rain" || kind == "thunder" || kind == "drizzle"
    return Sky(
        phase, dim(top, l.grey, l.dark), dim(bottom, l.grey, l.dark * 0.8), body, dim(halo, l.grey, 0.0),
        listOf(dim(ridges[0], l.grey * 0.8, l.dark * 0.7), dim(ridges[1], l.grey * 0.8, l.dark * 0.6), dim(ridges[2], l.grey * 0.6, l.dark * 0.5), dim(ridges[3], l.grey * 0.5, l.dark * 0.4)),
        tree, if (kind == "snow") toGrey(cloud, 0.5) else dim(cloud, l.grey + 0.2, l.dark * if (wet) 1.1 else 0.6),
        toGrey(scrim, l.grey * 0.4), text, maxOf(clouds, l.clouds), stars * l.stars, muted,
    )
}

/** The same scene in evening light, for dark mode: the sun hangs low and amber, so white words read over it. What is dark already stays as it was, the moon too. */
fun Sky.inEvening(): Sky {
    fun lit(c: Int): Int {
        val y = (0.299 * (c shr 16 and 255) + 0.587 * (c shr 8 and 255) + 0.114 * (c and 255)) / 255
        fun part(s: Int, light: Double) = Math.round((c shr s and 255) * (1 - y * (1 - light))).toInt() shl s
        return part(16, 0.14) or part(8, 0.28) or part(0, 0.48)
    }
    val day = ((0.299 * (top shr 16 and 255) + 0.587 * (top shr 8 and 255) + 0.114 * (top and 255)) / 255 - 0.1).div(0.15).coerceIn(0.0, 1.0)
    return Sky(phase, lit(top), lit(bottom), mix(body, 0xe0a860, day), mix(halo, lit(top), 0.6), ridges.map(::lit), lit(tree), lit(cloud), scrim, text, clouds * 0.7f, stars, muted)
}

/** The sun by day and the moon by night, each on a shallow arc; places are 0..1 across the picture. */
class Body(val sun: Boolean, val x: Float, val y: Float)

fun bodyAt(minute: Float): Body {
    val m = wrapMinute(minute).toDouble()
    val sun = m >= SUNRISE && m < SUNSET
    val t = if (sun) (m - SUNRISE) / (SUNSET - SUNRISE) else (if (m >= SUNSET) m - SUNSET else m + DAY - SUNSET) / (DAY - (SUNSET - SUNRISE))
    return Body(sun, (0.52 + (0.93 - 0.52) * t).toFloat(), (0.6 - (0.6 - 0.2) * sin(PI * t)).toFloat())
}

/** Dusk's fireflies: in from 17:45, gone by 20:30. */
fun fireflies(minute: Float): Float {
    val m = wrapMinute(minute)
    fun ramp(a: Int, b: Int) = ((m - a) / (b - a)).coerceIn(0f, 1f)
    return 0.85f * minOf(ramp(17 * 60 + 45, 18 * 60 + 15), 1 - ramp(19 * 60 + 45, 20 * 60 + 30))
}

/** Which of the four parts of the day; a drag ticks each time it changes. */
fun partOfDay(minute: Float): Int = CHANGES.count { minute >= it.first } % 4

// Dragging the sky

const val KEY_STEP = 30f

fun wrapMinute(m: Float): Float = ((m % DAY) + DAY) % DAY

/** Across the whole island is twelve hours; right is later. */
fun draggedTo(start: Float, dx: Float, width: Float): Float = wrapMinute(if (width <= 0) start else start + dx / width * 720)

/** Minutes from one time to another, the short way round the clock. */
fun shortWay(from: Float, to: Float): Float = (wrapMinute(to) - wrapMinute(from)).let { if (it > DAY / 2) it - DAY else if (it <= -DAY / 2) it + DAY else it }

/** "6:40 pm" */
fun clockText(minute: Float): String {
    val m = floor(wrapMinute(minute)).toInt()
    return "${(m / 60 + 11) % 12 + 1}:${"%02d".format(m % 60)} ${if (m < 720) "am" else "pm"}"
}

/** Whether it was done on each of the last days, oldest first. */
fun Habit.lastDays(today: DateKey, n: Int = 7): List<Boolean> = (n - 1 downTo 0).map { doneOn(today.plusDays(-it)) }
